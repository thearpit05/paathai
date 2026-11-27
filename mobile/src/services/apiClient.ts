import * as SecureStore from 'expo-secure-store';
import { APP_CONFIG } from '@/constants/config';

const ACCESS_TOKEN_KEY = 'paathai_access_token';
const REFRESH_TOKEN_KEY = 'paathai_refresh_token';
const CUSTOM_API_URL_KEY = 'paathai_custom_api_url';

let cachedApiUrl: string | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'api_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function getApiBaseUrl(): Promise<string> {
  if (cachedApiUrl) return cachedApiUrl;
  try {
    const saved = await SecureStore.getItemAsync(CUSTOM_API_URL_KEY);
    if (saved && saved.trim().length > 0) {
      cachedApiUrl = saved.trim().replace(/\/+$/, '');
      return cachedApiUrl;
    }
  } catch {
    // Fallback to env default
  }
  return APP_CONFIG.apiUrl.replace(/\/+$/, '');
}

export async function setApiBaseUrl(url: string | null): Promise<string> {
  if (!url || !url.trim()) {
    cachedApiUrl = null;
    await SecureStore.deleteItemAsync(CUSTOM_API_URL_KEY);
    return APP_CONFIG.apiUrl;
  }
  let normalized = url.trim().replace(/\/+$/, '');
  if (!normalized.endsWith('/api/v1')) {
    normalized = `${normalized}/api/v1`;
  }
  cachedApiUrl = normalized;
  await SecureStore.setItemAsync(CUSTOM_API_URL_KEY, normalized);
  return normalized;
}

export async function checkBackendHealth(overrideUrl?: string): Promise<{ ok: boolean; url: string; message: string }> {
  const base = overrideUrl ? overrideUrl.trim().replace(/\/+$/, '') : await getApiBaseUrl();
  const target = base.endsWith('/api/v1') ? `${base}/health` : `${base}/api/v1/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(target, { signal: controller.signal });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      return { ok: true, url: base, message: json.message || 'Connected to PAATHAI API' };
    }
    return { ok: false, url: base, message: `Server returned HTTP ${res.status}` };
  } catch (err: unknown) {
    return {
      ok: false,
      url: base,
      message: err instanceof Error && err.name === 'AbortError' ? 'Connection timed out (35s)' : 'Cannot reach PAATHAI backend server',
    };
  } finally {
    clearTimeout(timer);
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

async function attemptTokenRefresh(baseUrl: string): Promise<string | null> {
  const refresh = await getRefreshToken();
  if (!refresh) return null;

  const res = await fetch(`${baseUrl}/auth/refresh`, {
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
  const baseUrl = await getApiBaseUrl();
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

  const fetchWithTimeout = async (bearer: string | null) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    const externalSignal = rest.signal;
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }
    try {
      return await fetch(`${baseUrl}${path}`, {
        ...rest,
        headers: buildHeaders(bearer),
        signal: controller.signal,
      });
    } catch (err: unknown) {
      if (externalSignal?.aborted) {
        throw new ApiError('Request cancelled', 0, 'aborted');
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiError('Server request timed out. Free cloud servers can take ~30s to wake up; please retry.', 504, 'timeout');
      }
      throw new ApiError(`Cannot reach server (${baseUrl}). Check internet or Server URL settings.`, 0, 'network_error');
    } finally {
      clearTimeout(timer);
    }
  };

  let response = await fetchWithTimeout(token);

  if (response.status === 401 && !skipAuth) {
    const newToken = await attemptTokenRefresh(baseUrl);
    if (newToken) {
      response = await fetchWithTimeout(newToken);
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
