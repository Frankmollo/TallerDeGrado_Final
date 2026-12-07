import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_URL,
  apiFetch,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '../config/api';

describe('apiFetch', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('attaches Authorization Bearer header when access token exists', async () => {
    setAuthTokens('token-initial', 'refresh-initial');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiFetch(`${API_URL}/apps/`);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestInit = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(requestInit.headers);
    expect(headers.get('Authorization')).toBe('Bearer token-initial');
  });

  it('rotates refresh token automatically on 401 and retries original request', async () => {
    setAuthTokens('expired-access', 'valid-refresh');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: 'fresh-access',
            refresh_token: 'fresh-refresh',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: 42 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiFetch(`${API_URL}/auth/me`);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getAccessToken()).toBe('fresh-access');
    expect(getRefreshToken()).toBe('fresh-refresh');

    const retryInit = fetchMock.mock.calls[2][1] as RequestInit;
    const retryHeaders = new Headers(retryInit.headers);
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-access');
  });

  it('clears stored session when token refresh fails after 401', async () => {
    setAuthTokens('expired-access', 'revoked-refresh');
    localStorage.setItem('nexus_user', JSON.stringify({ id: 1, nombre: 'Admin' }));

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response('Forbidden', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiFetch(`${API_URL}/admin/stats`);

    expect(res.status).toBe(401);
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(localStorage.getItem('nexus_user')).toBeNull();
    clearAuthTokens();
  });
});
