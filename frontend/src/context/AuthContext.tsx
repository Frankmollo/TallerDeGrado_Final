import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  API_URL,
  apiFetch,
  buildNotificationWsUrl,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '../config/api';
import { useToast } from './ToastContext';

export { API_URL } from '../config/api';

export interface User {
  id: number;
  nombre: string;
  correo: string;
  rol: 'VENDEDOR' | 'COMPRADOR' | 'ADMIN';
  plan_suscripcion: string;
  consultas_ia: number;
  manuales_generados_mes?: number;
  mensajes_chat_ia?: number;
  sugerencias_precio_diarias?: number;
  telefono?: string;
  descripcion?: string;
  foto_url?: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  user: User;
}

export interface NotificationItem {
  id: number;
  titulo: string;
  mensaje?: string | null;
  leido: boolean;
  type?: string;
  fecha_creacion?: string;
}

export interface AuthContextType {
  user: User | null;
  login: (correo: string, pass: string) => Promise<User | null>;
  register: (nombre: string, correo: string, pass: string, rol: string) => Promise<User | null>;
  logout: () => void;
  updateProfile: (data: Partial<User>) => Promise<boolean>;
  uploadPhoto: (file: File) => Promise<boolean>;
  updateLocalUser: (data: Partial<User>) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  markAsRead: (id: number) => void;
  requestPushPermission: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function subscribeToPush(userId: number): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.ready;
    const vapidRes = await apiFetch(`${API_URL}/notificaciones/vapid-public-key`);
    if (!vapidRes.ok) {
      return;
    }
    const { public_key } = (await vapidRes.json()) as { public_key?: string };
    if (!public_key) {
      return;
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      });
    }

    const keys = subscription.toJSON().keys;
    await apiFetch(`${API_URL}/notificaciones/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario_id: userId,
        endpoint: subscription.endpoint,
        keys: {
          p256dh: keys?.p256dh,
          auth: keys?.auth,
        },
      }),
    });
  } catch (e) {
    console.error('Error suscribiendo a push', e);
  }
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { showToast } = useToast();
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('nexus_user');
      return saved ? (JSON.parse(saved) as User) : null;
    } catch {
      return null;
    }
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const pingIntervalRef = useRef<number | null>(null);

  const cleanupNotificationResources = useCallback(() => {
    if (pingIntervalRef.current !== null) {
      window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onmessage = null;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      return;
    }

    let cancelled = false;

    const verifySession = async () => {
      try {
        const res = await apiFetch(`${API_URL}/auth/me`);
        if (cancelled) {
          return;
        }
        if (res.ok) {
          const freshUser = (await res.json()) as User;
          setUser(freshUser);
        } else if (res.status === 401 || res.status === 403 || res.status === 404) {
          clearAuthTokens();
          localStorage.removeItem('nexus_user');
          setUser(null);
        }
      } catch {
        void 0;
      }
    };

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) {
      localStorage.setItem('nexus_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('nexus_user');
    }
  }, [user]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) {
      cleanupNotificationResources();
      return;
    }

    let cancelled = false;

    const initNotifications = async () => {
      try {
        const res = await apiFetch(`${API_URL}/notificaciones/${userId}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as NotificationItem[];
          setNotifications(data);
          setUnreadCount(data.filter((n) => !n.leido).length);
        }

        if (cancelled) {
          return;
        }

        const wsToken = getAccessToken();
        if (wsToken) {
          cleanupNotificationResources();
          const ws = new WebSocket(buildNotificationWsUrl(userId, wsToken));
          wsRef.current = ws;

          ws.onmessage = (event) => {
            if (event.data === 'pong') {
              return;
            }
            try {
              const notif = JSON.parse(event.data) as NotificationItem;
              if (notif.type === 'NEW_NOTIFICATION') {
                setNotifications((prev) => [{ ...notif, leido: notif.leido ?? false }, ...prev]);
                setUnreadCount((prev) => prev + 1);
                try {
                  new Audio('/notification.mp3').play().catch(() => {});
                } catch {
                  void 0;
                }
              }
            } catch {
              void 0;
            }
          };

          pingIntervalRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('ping');
            }
          }, 30000);
        }

        if ('serviceWorker' in navigator && 'PushManager' in window) {
          await navigator.serviceWorker.register('/sw.js');
          if (!cancelled && 'Notification' in window && Notification.permission === 'granted') {
            await subscribeToPush(userId);
          }
        }
      } catch (e) {
        console.error('Error inicializando notificaciones', e);
      }
    };

    void initNotifications();

    return () => {
      cancelled = true;
      cleanupNotificationResources();
    };
  }, [user?.id, cleanupNotificationResources]);

  const requestPushPermission = async () => {
    if (!user || !('Notification' in window)) {
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      await subscribeToPush(user.id);
      showToast('Notificaciones activadas exitosamente.', 'success');
    } else {
      showToast('Permiso denegado para notificaciones.', 'warning');
    }
  };

  const markAsRead = (id: number) => {
    if (!user) {
      return;
    }
    const target = notifications.find((n) => n.id === id);
    if (!target || target.leido) {
      return;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, leido: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    apiFetch(`${API_URL}/notificaciones/${id}/leer?usuario_id=${user.id}`, {
      method: 'POST',
    }).catch(() => {});
  };

  const login = async (correo: string, pass: string): Promise<User | null> => {
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo, password: pass }),
      });
      if (res.ok) {
        const data = (await res.json()) as AuthTokenResponse;
        setAuthTokens(data.access_token, data.refresh_token);
        setUser(data.user);
        return data.user;
      }
      return null;
    } catch {
      return null;
    }
  };

  const register = async (
    nombre: string,
    correo: string,
    pass: string,
    rol: string
  ): Promise<User | null> => {
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, correo, password: pass, rol }),
      });
      if (res.ok) {
        const data = (await res.json()) as AuthTokenResponse;
        setAuthTokens(data.access_token, data.refresh_token);
        setUser(data.user);
        return data.user;
      }
      return null;
    } catch {
      return null;
    }
  };

  const logout = () => {
    const refreshToken = getRefreshToken();
    const accessToken = getAccessToken();

    cleanupNotificationResources();
    clearAuthTokens();
    localStorage.removeItem('nexus_user');
    setNotifications([]);
    setUnreadCount(0);
    setUser(null);

    const revokeSession = async () => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
        await fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      } catch {
        void 0;
      }
    };

    void revokeSession();
  };

  const updateProfile = async (data: Partial<User>): Promise<boolean> => {
    if (!user) {
      return false;
    }
    try {
      const res = await apiFetch(`${API_URL}/auth/profile/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        setUser((await res.json()) as User);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const uploadPhoto = async (file: File): Promise<boolean> => {
    if (!user) {
      return false;
    }
    try {
      const form = new FormData();
      form.append('foto', file);
      const res = await apiFetch(`${API_URL}/auth/profile/${user.id}/photo`, {
        method: 'POST',
        body: form,
      });
      if (res.ok) {
        setUser((await res.json()) as User);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const updateLocalUser = useCallback((data: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...data } : prev));
  }, []);

  const activeNotifications = user ? notifications : [];
  const activeUnreadCount = user ? unreadCount : 0;

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        updateProfile,
        uploadPhoto,
        updateLocalUser,
        notifications: activeNotifications,
        unreadCount: activeUnreadCount,
        markAsRead,
        requestPushPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
