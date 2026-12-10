import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

// Talks to the Flask AI service. If it is down or slow, callers get a clear 503 instead of a hang.
export async function callAi<T = any>(path: string, body?: unknown, method: 'GET' | 'POST' = 'POST'): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.AI_SERVICE_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.AI_SERVICE_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(env.AI_SERVICE_KEY && { 'X-Service-Key': env.AI_SERVICE_KEY }) },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      signal: controller.signal,
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 400) throw new ApiError(400, 'VALIDATION_ERROR', data?.message ?? 'The AI service rejected the input', data?.error?.details);
      throw new ApiError(503, 'AI_UNAVAILABLE', 'The AI service could not complete the request');
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(503, 'AI_UNAVAILABLE', 'The AI service is not reachable right now. Your records are safe; try again shortly');
  } finally {
    clearTimeout(timer);
  }
}

// For pages that can still show something useful without the AI service.
export async function tryAi<T = any>(path: string, body?: unknown, method: 'GET' | 'POST' = 'POST'): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await callAi<T>(path, body, method) };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
