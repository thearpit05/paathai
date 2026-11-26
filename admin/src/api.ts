const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export function getAdminToken(): string | null {
  return sessionStorage.getItem('paathai_admin_token');
}

export function setAdminToken(token: string | null): void {
  if (token) sessionStorage.setItem('paathai_admin_token', token);
  else sessionStorage.removeItem('paathai_admin_token');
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
    throw new Error(json?.message || `Admin request failed (${res.status})`);
  }
  return json.data as T;
}
