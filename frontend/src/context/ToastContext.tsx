import React, { createContext, useCallback, useContext, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faCheckCircle,
  faExclamationCircle,
  faExclamationTriangle,
  faInfoCircle,
  faTimes
} from '@fortawesome/free-solid-svg-icons';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TOAST_STYLES: Record<ToastType, { border: string; bg: string; color: string; icon: IconDefinition }> = {
  success: {
    border: 'rgba(16, 185, 129, 0.45)',
    bg: 'rgba(6, 78, 59, 0.92)',
    color: '#a7f3d0',
    icon: faCheckCircle,
  },
  error: {
    border: 'rgba(239, 68, 68, 0.45)',
    bg: 'rgba(127, 29, 29, 0.92)',
    color: '#fecaca',
    icon: faExclamationCircle,
  },
  warning: {
    border: 'rgba(245, 158, 11, 0.45)',
    bg: 'rgba(120, 53, 15, 0.92)',
    color: '#fde68a',
    icon: faExclamationTriangle,
  },
  info: {
    border: 'rgba(59, 130, 246, 0.45)',
    bg: 'rgba(30, 58, 138, 0.92)',
    color: '#bfdbfe',
    icon: faInfoCircle,
  },
};

let nextToastId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(item => item.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = nextToastId;
    nextToastId += 1;
    setToasts(prev => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(item => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          top: '84px',
          right: '20px',
          zIndex: 2000,
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          maxWidth: 'min(380px, calc(100vw - 32px))',
          pointerEvents: 'none',
        }}
      >
        {toasts.map(toast => {
          const palette = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              className="animate-fade-in"
              style={{
                pointerEvents: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '14px 16px',
                borderRadius: '12px',
                background: palette.bg,
                border: `1px solid ${palette.border}`,
                color: palette.color,
                boxShadow: '0 12px 30px rgba(0, 0, 0, 0.45)',
                backdropFilter: 'blur(12px)',
                fontSize: '0.92rem',
                fontWeight: 500,
                lineHeight: 1.4,
              }}
            >
              <FontAwesomeIcon icon={palette.icon} style={{ fontSize: '1.1rem', flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{toast.message}</span>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label="Cerrar notificación"
                style={{
                  background: 'none',
                  border: 'none',
                  color: palette.color,
                  cursor: 'pointer',
                  padding: '4px',
                  opacity: 0.8,
                }}
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
