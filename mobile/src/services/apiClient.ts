import * as SecureStore from 'expo-secure-store';
import { APP_CONFIG } from '@/constants/config';

const ACCESS_TOKEN_KEY = 'paathai_access_token';
const REFRESH_TOKEN_KEY = 'paathai_refresh_token';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'api_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

async function attemptTokenRefresh(): Promise<string | null> {
  const refresh = await getRefreshToken();
  if (!refresh) return null;

  const res = await fetch(`${APP_CONFIG.apiUrl}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!res.ok) {
    await clearTokens();
    return null;
  }
  const json = await res.json();
  if (!json?.success || !json?.data?.access_token) {
    await clearTokens();
    return null;
  }
  await saveTokens(json.data.access_token, json.data.refresh_token);
  return json.data.access_token;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth = false, headers, ...rest } = options;
  const token = skipAuth ? null : await getAccessToken();

  const buildHeaders = (bearer: string | null): Record<string, string> => {
    const base: Record<string, string> = {};
    if (!(rest.body instanceof FormData)) {
      base['Content-Type'] = 'application/json';
    }
    if (bearer) {
      base['Authorization'] = `Bearer ${bearer}`;
    }
    return { ...base, ...(headers as Record<string, string> | undefined) };
  };

  let response = await fetch(`${APP_CONFIG.apiUrl}${path}`, {
    ...rest,
    headers: buildHeaders(token),
  });

  if (response.status === 401 && !skipAuth) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      response = await fetch(`${APP_CONFIG.apiUrl}${path}`, {
        ...rest,
        headers: buildHeaders(newToken),
      });
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
      payload?.error?.code || 'request_failed'
    );
  }
  return payload.data as T;
}
