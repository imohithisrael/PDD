import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

// The phone app talks to the same API as the website. EXPO_PUBLIC_API_URL can point it somewhere else,
// for example the API running on your laptop: http://192.168.1.20:5000/api/v1
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string | undefined) || 'https://api.gutgenome.in/api/v1';

// The access token lives in memory only. The refresh token is an HttpOnly cookie that the phone's own
// network layer keeps and sends back to /auth/refresh, the same way a browser does.
let accessToken: string | null = null;
let onExpired: (() => void) | null = null;

export const setAccessToken = (t: string | null) => (accessToken = t);
export const getAccessToken = () => accessToken;
export const setSessionExpiredHandler = (fn: () => void) => (onExpired = fn);

export const api = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 30000 });

// On launch the app first restores the session from the refresh cookie. Requests made by screens in
// the meantime wait for that, so they go out with a token instead of failing and retrying.
let markReady: () => void = () => {};
const ready = new Promise<void>((resolve) => { markReady = resolve; });
export const sessionRestored = () => markReady();

api.interceptors.request.use(async (config) => {
  if (!config.url?.startsWith('/auth/')) await ready;
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One refresh at a time: if several requests fail together, they all wait for the same refresh.
let refreshing: Promise<string | null> | null = null;
export function refreshSession() {
  refreshing ??= axios
    .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 60000 })
    .then((r) => {
      setAccessToken(r.data.data.accessToken);
      return accessToken;
    })
    .catch(() => {
      setAccessToken(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.response.use(undefined, async (error: AxiosError<any>) => {
  const original = error.config as AxiosRequestConfig & { _retried?: boolean };
  const code = error.response?.data?.error?.code;
  const isAuthCall = original?.url?.startsWith('/auth/');
  if (error.response?.status === 401 && !original?._retried && !isAuthCall && (code === 'TOKEN_EXPIRED' || code === 'UNAUTHENTICATED')) {
    original._retried = true;
    const token = await refreshSession();
    if (token) return api(original);
    onExpired?.();
  }
  return Promise.reject(error);
});

// Pulls a readable message out of an API error for toasts and form errors.
export function errorMessage(err: unknown, fallback = 'Something went wrong. Try again.') {
  const e = err as AxiosError<any>;
  const data = e?.response?.data;
  if (data?.message) {
    const details = data.error?.details;
    const first = details && !Array.isArray(details) ? (Object.values(details).flat()[0] as string | undefined) : undefined;
    return first && first !== data.message ? `${data.message}: ${first}` : (data.message as string);
  }
  if (e?.code === 'ECONNABORTED') return 'The request took too long. The server may be waking up, so try again in a moment.';
  if (e?.message === 'Network Error') return 'Cannot reach the GutGenome server. Check your internet connection.';
  if (err instanceof Error && !('response' in err)) return err.message;
  return fallback;
}

export async function get<T = any>(url: string, params?: Record<string, unknown>) {
  return (await api.get(url, { params })).data.data as T;
}
export async function getWithMeta<T = any>(url: string, params?: Record<string, unknown>) {
  const r = await api.get(url, { params });
  return { data: r.data.data as T, meta: r.data.meta };
}
export async function post<T = any>(url: string, body?: unknown) {
  return (await api.post(url, body)).data as { message: string; data: T };
}
export async function put<T = any>(url: string, body?: unknown) {
  return (await api.put(url, body)).data as { message: string; data: T };
}
export async function del(url: string, body?: unknown) {
  return (await api.delete(url, { data: body })).data as { message: string };
}

// Downloads a file from the API (a report, a CSV template, the full export) and opens the share
// sheet, so it can be saved to Files, sent on WhatsApp or opened in another app.
export async function downloadAndShare(url: string, fallbackName = 'gutgenome-download') {
  if (Platform.OS === 'web') {
    const r = await api.get(url, { responseType: 'blob' });
    const name = /filename="([^"]+)"/.exec(r.headers['content-disposition'] ?? '')?.[1] ?? fallbackName;
    const href = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 2000);
    return;
  }
  // An expired access token is refreshed first, because the file download does not go through axios.
  if (!accessToken) await refreshSession();
  const headers: Record<string, string> = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
  const file = await File.downloadFileAsync(`${API_URL}${url}`, Paths.cache, { headers, idempotent: true });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { dialogTitle: file.name });
}
