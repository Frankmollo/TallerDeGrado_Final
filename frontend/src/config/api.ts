export const API_URL = import.meta.env.VITE_API_URL || '/api';

export const API_BASE = API_URL.replace(/\/api\/?$/, '');

const ACCESS_TOKEN_KEY = 'nexus_access_token';
const REFRESH_TOKEN_KEY = 'nexus_refresh_token';
const USER_STORAGE_KEY = 'nexus_user';

interface RefreshTokenResponse {
  access_token: string;
  refresh_token: string;
  user?: Record<string, unknown>;
}

let refreshPromise: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthTokens(accessToken: string, refreshToken: string): void {
  try {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } catch {
    void 0;
  }
}

export function clearAuthTokens(): void {
  try {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    void 0;
  }
}

function clearStoredSession(): void {
  clearAuthTokens();
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    void 0;
  }
}

function isAuthBypassUrl(url: string): boolean {
  return url.includes('/auth/refresh') || url.includes('/auth/login');
}

function buildRequestInit(init: RequestInit | undefined, token: string | null): RequestInit {
  const headers = new Headers(init?.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init?.body instanceof FormData) {
    headers.delete('Content-Type');
  }
  return {
    ...init,
    headers,
  };
}

async function performTokenRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      clearStoredSession();
      return null;
    }

    const data = (await response.json()) as RefreshTokenResponse;
    if (!data.access_token || !data.refresh_token) {
      clearStoredSession();
      return null;
    }

    setAuthTokens(data.access_token, data.refresh_token);
    if (data.user) {
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
      } catch {
        void 0;
      }
    }
    return data.access_token;
  } catch {
    clearStoredSession();
    return null;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const accessToken = getAccessToken();
  const initialResponse = await fetch(input, buildRequestInit(init, accessToken));

  if (initialResponse.status !== 401 || isAuthBypassUrl(input) || !getRefreshToken()) {
    return initialResponse;
  }

  const newAccessToken = await refreshAccessToken();
  if (!newAccessToken) {
    return initialResponse;
  }

  return fetch(input, buildRequestInit(init, newAccessToken));
}

export function resolveMediaUrl(path?: string | null): string {
  if (!path) {
    return '';
  }
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}

export function buildNotificationWsUrl(userId: number, token?: string | null): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const baseUrl = `${protocol}//${window.location.host}/api/notificaciones/ws/${userId}`;
  if (token) {
    return `${baseUrl}?token=${encodeURIComponent(token)}`;
  }
  return baseUrl;
}
