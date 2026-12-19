import { apiUrl } from './api';
import type { UserProfile } from '../types';

export const ADMIN_EMAIL = 'amirdesign1991@gmail.com';

// Session token is kept strictly in memory (never stored in localStorage/sessionStorage)
let activeToken = '';

export function setAuthToken(token: string): void {
  activeToken = token;
}

export function getAuthToken(): string {
  return activeToken;
}

export function clearAuthToken(): void {
  activeToken = '';
}

export function isVerifiedAdminUser(user: UserProfile | null): boolean {
  return Boolean(user && user.role === 'admin');
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  const res = await fetch(apiUrl(path), {
    ...options,
    headers,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const rawError =
      data && typeof data === 'object' && 'error' in data
        ? (data as { error: unknown }).error
        : null;
    const errMsg = rawError ? String(rawError) : 'خطا در ارتباط با سرور';
    const err = new Error(errMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}
