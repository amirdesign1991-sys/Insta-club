import { Capacitor } from '@capacitor/core';

const DEFAULT_API_BASE = 'https://insta.dokanoapp.ir';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  if (isNativeApp()) {
    const envBase = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).trim();
    return envBase.replace(/\/+$/, '');
  }
  return '';
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalized}` : normalized;
}
