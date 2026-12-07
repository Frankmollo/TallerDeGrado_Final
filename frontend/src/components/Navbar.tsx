import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore,
  faUser,
  faSignOutAlt,
  faChevronRight,
  faBell,
  faCheck,
  faBars,
  faTimes,
  faSun,
  faMoon,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth, type NotificationItem } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import './Navbar.css';

function renderNotificationMessage(message?: string | null) {
  return (message ?? '').split(/(\*\*.*?\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index} style={{ color: 'var(--text-primary)' }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

const Navbar: React.FC = () => {
  const { user, logout, notifications, unreadCount, markAsRead, requestPushPermission } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const currentRoute = `${location.pathname}${location.search}`;
  const [openNotifsRoute, setOpenNotifsRoute] = useState<string | null>(null);
  const [openMenuRoute, setOpenMenuRoute] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(
    'Notification' in window && Notification.permission === 'granted'
  );
  const navRef = useRef<HTMLElement | null>(null);

  const showNotifs = openNotifsRoute === currentRoute;
  const mobileMenuOpen = openMenuRoute === currentRoute;

  useEffect(() => {
    if (!showNotifs && !mobileMenuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenNotifsRoute(null);
        setOpenMenuRoute(null);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenNotifsRoute(null);
        setOpenMenuRoute(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [showNotifs, mobileMenuOpen]);

  const closeMobileMenu = () => {
    setOpenMenuRoute(null);
  };

  const handleLogout = () => {
    closeMobileMenu();
    setOpenNotifsRoute(null);
    logout();
    navigate('/');
  };

  const handleEnablePush = async () => {
    await requestPushPermission();
    setPushEnabled('Notification' in window && Notification.permission === 'granted');
  };

  return (
    <nav ref={navRef} className="navbar glass">
      <div className="container nav-content">
        <Link to="/" className="brand">
          <FontAwesomeIcon icon={faStore} className="brand-icon" />
          <span className="brand-name">
            Nexus<span className="text-gradient">App</span>
          </span>
        </Link>

        <div className="nav-links">
          {(!user || user.rol !== 'VENDEDOR') && (
            <Link to="/marketplace" className="nav-link">
              Explorar Marketplace
            </Link>
          )}
          {user && user.rol === 'VENDEDOR' && (
            <>
              <Link to="/portfolio" className="nav-link">
                Mis Aplicaciones
              </Link>
              <Link to="/sales" className="nav-link">
                Ventas
              </Link>
            </>
          )}
          {user && user.rol === 'COMPRADOR' && (
            <Link to="/purchases" className="nav-link">
              Mis Compras
            </Link>
          )}
          {user && user.rol === 'ADMIN' && (
            <Link to="/admin" className="nav-link" style={{ color: '#8B5CF6', fontWeight: 'bold' }}>
              Panel Admin
            </Link>
          )}
        </div>

        <div className="nav-auth">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
          >
            <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
          </button>
          {user ? (
            <div className="user-menu">
              <div style={{ position: 'relative' }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    setOpenNotifsRoute((prev) => (prev === currentRoute ? null : currentRoute))
                  }
                  style={{
                    position: 'relative',
                    border: 'none',
                    background: 'rgba(255,255,255,0.05)',
                  }}
                >
                  <FontAwesomeIcon icon={faBell} />
                  {unreadCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: -5,
                        right: -5,
                        background: '#ef4444',
                        color: 'white',
                        fontSize: '0.65rem',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        fontWeight: 'bold',
                      }}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '120%',
                      right: 0,
                      width: '320px',
                      background: 'var(--surface-color)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '14px',
                      padding: '16px',
                      boxShadow: 'var(--card-shadow)',
                      zIndex: 100,
                    }}
                  >
                    <h4
                      style={{
                        margin: '0 0 12px 0',
                        fontSize: '1rem',
                        color: 'var(--text-primary)',
                        borderBottom: '1px solid var(--border-color)',
                        paddingBottom: '8px',
                      }}
                    >
                      Notificaciones
                    </h4>
                    {notifications.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        No hay notificaciones.
                      </p>
                    ) : (
                      <div
                        style={{
                          maxHeight: '300px',
                          overflowY: 'auto',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        {notifications.map((n: NotificationItem) => (
                          <div
                            key={n.id}
                            style={{
                              background: n.leido ? 'var(--bg-color)' : 'var(--pill-bg)',
                              border: n.leido
                                ? '1px solid var(--border-color)'
                                : '1px solid rgba(59, 130, 246, 0.35)',
                              padding: '10px',
                              borderRadius: '8px',
                              position: 'relative',
                            }}
                          >
                            <p
                              style={{
                                margin: '0 0 4px 0',
                                fontWeight: 'bold',
                                fontSize: '0.9rem',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {n.titulo}
                            </p>
                            <p
                              style={{
                                margin: 0,
                                fontSize: '0.8rem',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {renderNotificationMessage(n.mensaje)}
                            </p>
                            {!n.leido && (
                              <button
                                onClick={() => markAsRead(n.id)}
                                style={{
                                  position: 'absolute',
                                  top: '10px',
                                  right: '10px',
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--primary)',
                                  cursor: 'pointer',
                                }}
                                title="Marcar como leída"
                              >
                                <FontAwesomeIcon icon={faCheck} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!pushEnabled && (
                      <button
                        onClick={handleEnablePush}
                        style={{
                          marginTop: '12px',
                          width: '100%',
                          background: 'var(--pill-bg)',
                          border: '1px solid var(--primary)',
                          color: 'var(--primary)',
                          padding: '8px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontWeight: 'bold',
                          fontSize: '0.8rem',
                        }}
                      >
                        Activar notificaciones en PC
                      </button>
                    )}
                  </div>
                )}
              </div>
              <Link to="/profile" className="btn btn-outline btn-sm">
                <FontAwesomeIcon icon={faUser} />
                Perfil
              </Link>
              <button onClick={handleLogout} className="btn btn-primary btn-sm">
                <FontAwesomeIcon icon={faSignOutAlt} />
                Cerrar Sesión
              </button>
            </div>
          ) : (
            <>
              <Link
                to="/demo"
                className="btn btn-outline"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                Cuenta Demo
              </Link>
              <Link to="/login" className="btn btn-outline">
                Iniciar Sesión
              </Link>
              <Link to="/register" className="btn btn-primary">
                Comenzar
                <FontAwesomeIcon icon={faChevronRight} />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          onClick={() => setOpenMenuRoute((prev) => (prev === currentRoute ? null : currentRoute))}
          aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={mobileMenuOpen}
        >
          <FontAwesomeIcon icon={mobileMenuOpen ? faTimes : faBars} />
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="mobile-drawer">
          <div className="mobile-drawer-links">
            {(!user || user.rol !== 'VENDEDOR') && (
              <Link to="/marketplace" className="mobile-nav-link" onClick={closeMobileMenu}>
                Explorar Marketplace
              </Link>
            )}
            {user && user.rol === 'VENDEDOR' && (
              <>
                <Link to="/portfolio" className="mobile-nav-link" onClick={closeMobileMenu}>
                  Mis Aplicaciones
                </Link>
                <Link to="/sales" className="mobile-nav-link" onClick={closeMobileMenu}>
                  Ventas
                </Link>
              </>
            )}
            {user && user.rol === 'COMPRADOR' && (
              <Link to="/purchases" className="mobile-nav-link" onClick={closeMobileMenu}>
                Mis Compras
              </Link>
            )}
            {user && user.rol === 'ADMIN' && (
              <Link
                to="/admin"
                className="mobile-nav-link mobile-nav-link-admin"
                onClick={closeMobileMenu}
              >
                Panel Admin
              </Link>
            )}
          </div>

          <div className="mobile-drawer-auth">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn btn-outline mobile-auth-btn"
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
              {theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}
            </button>
            {user ? (
              <>
                <Link
                  to="/profile"
                  className="btn btn-outline mobile-auth-btn"
                  onClick={closeMobileMenu}
                >
                  <FontAwesomeIcon icon={faUser} />
                  Perfil
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-primary mobile-auth-btn"
                >
                  <FontAwesomeIcon icon={faSignOutAlt} />
                  Cerrar Sesión
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/demo"
                  className="btn btn-outline mobile-auth-btn"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  onClick={closeMobileMenu}
                >
                  Cuenta Demo
                </Link>
                <Link
                  to="/login"
                  className="btn btn-outline mobile-auth-btn"
                  onClick={closeMobileMenu}
                >
                  Iniciar Sesión
                </Link>
                <Link
                  to="/register"
                  className="btn btn-primary mobile-auth-btn"
                  onClick={closeMobileMenu}
                >
                  Comenzar
                  <FontAwesomeIcon icon={faChevronRight} />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
