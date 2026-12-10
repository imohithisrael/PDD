import axios, { AxiosError, type AxiosRequestConfig } from 'axios';

// The access token lives in memory only (never localStorage), so a script injected into the page cannot
// read it from storage. The refresh token is an HttpOnly cookie the browser sends to /auth/refresh.
let accessToken: string | null = null;
let onExpired: (() => void) | null = null;

export const setAccessToken = (t: string | null) => (accessToken = t);
export const getAccessToken = () => accessToken;
export const setSessionExpiredHandler = (fn: () => void) => (onExpired = fn);

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  withCredentials: true,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One refresh at a time: if several requests fail together, they all wait for the same refresh.
let refreshing: Promise<string | null> | null = null;
export function refreshSession() {
  refreshing ??= axios
    .post(`${api.defaults.baseURL}/auth/refresh`, {}, { withCredentials: true })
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
    // Validation errors carry per-field details. Show the first one so the user knows what to fix.
    const details = data.error?.details;
    const first = details && !Array.isArray(details) ? (Object.values(details).flat()[0] as string | undefined) : undefined;
    return first && first !== data.message ? `${data.message}: ${first}` : (data.message as string);
  }
  if (e?.code === 'ECONNABORTED') return 'The request took too long. Check your connection and try again.';
  if (e?.message === 'Network Error') return 'Cannot reach the GutGenome server. Check that it is running.';
  return fallback;
}
export const errorCode = (err: unknown) => (err as AxiosError<any>)?.response?.data?.error?.code as string | undefined;
export const fieldErrors = (err: unknown) => ((err as AxiosError<any>)?.response?.data?.error?.details ?? {}) as Record<string, string[] | string>;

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

// Downloads a file through the API client so the access token is sent with the request.
export async function downloadFile(url: string, fallbackName = 'gutgenome-download') {
  const r = await api.get(url, { responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(r.headers['content-disposition'] ?? '')?.[1] ?? fallbackName;
  const href = URL.createObjectURL(r.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
