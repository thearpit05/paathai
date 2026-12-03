import type { AdminUserSession } from './types';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const TOKEN_KEY = 'paathai_admin_token';
const SESSION_USER_KEY = 'paathai_admin_user';

export function getAdminToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null): void {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(SESSION_USER_KEY);
  }
}

export function getAdminUser(): AdminUserSession | null {
  const raw = sessionStorage.getItem(SESSION_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AdminUserSession;
  } catch {
    return null;
  }
}

export function setAdminUser(user: AdminUserSession | null): void {
  if (user) sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
  else sessionStorage.removeItem(SESSION_USER_KEY);
}

export class AdminApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new AdminApiError(
      json?.message || `Admin request failed (${res.status})`,
      res.status,
      json?.error,
    );
  }
  return json.data as T;
}
