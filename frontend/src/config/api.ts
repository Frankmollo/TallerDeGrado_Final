export const API_URL = import.meta.env.VITE_API_URL || '/api';

export const API_BASE = API_URL.replace(/\/api\/?$/, '');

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

export function buildNotificationWsUrl(userId: number): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/notificaciones/ws/${userId}`;
}
