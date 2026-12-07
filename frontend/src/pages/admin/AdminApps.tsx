import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faSearch,
  faShieldHalved,
  faCheckCircle,
  faBan,
  faExclamationCircle,
  faTimes
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { API_URL, apiFetch } from '../../config/api';
import ConfirmModal from '../../components/ConfirmModal';
import LoadingState from '../../components/LoadingState';

type StatusFilter = 'TODAS' | 'EN_REVISION' | 'ACTIVA' | 'INACTIVA';

interface AdminAppItem {
  id: number;
  titulo: string | null;
  estado: string;
  precio_venta: number;
  sello_calidad: boolean;
  fecha_publicacion: string | null;
}

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'TODAS', label: 'Todas' },
  { key: 'EN_REVISION', label: 'En Revisión' },
  { key: 'ACTIVA', label: 'Activas' },
  { key: 'INACTIVA', label: 'Inactivas' }
];

const getStatusBadgeStyle = (estado: string): { background: string; color: string } => {
  if (estado === 'ACTIVA') {
    return { background: 'rgba(16,185,129,0.1)', color: '#10B981' };
  }
  if (estado === 'INACTIVA') {
    return { background: 'rgba(239,68,68,0.1)', color: '#EF4444' };
  }
  return { background: 'rgba(245,158,11,0.1)', color: '#F59E0B' };
};

const formatDate = (value?: string | null): string => {
  if (!value) return 'Sin fecha';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Sin fecha' : parsed.toLocaleDateString();
};

const AdminApps: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;
  const [apps, setApps] = useState<AdminAppItem[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODAS');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [pendingSelloApp, setPendingSelloApp] = useState<{ id: number; currentSello: boolean } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const requestKey = userId !== null ? `${userId}:${reloadKey}` : null;
  const loading = requestKey !== null && loadedKey !== requestKey;

  useEffect(() => {
    if (!requestKey) {
      return;
    }

    let isCancelled = false;

    const loadApps = async () => {
      try {
        const res = await apiFetch(`${API_URL}/admin/apps`);
        const data = res.ok ? await res.json() : [];
        if (!isCancelled) {
          setApps(Array.isArray(data) ? (data as AdminAppItem[]) : []);
        }
      } catch (err) {
        console.error(err);
        if (!isCancelled) {
          setApps([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadedKey(requestKey);
        }
      }
    };

    void loadApps();

    return () => {
      isCancelled = true;
    };
  }, [requestKey]);

  const toggleSello = (appId: number, currentSello: boolean) => {
    if (!user) return;
    setPendingSelloApp({ id: appId, currentSello });
  };

  const confirmToggleSello = async () => {
    if (!user || !pendingSelloApp) return;
    const { id: appId, currentSello } = pendingSelloApp;
    setPendingSelloApp(null);
    setErrorMsg('');
    try {
      const res = await apiFetch(`${API_URL}/admin/apps/${appId}/sello`, { method: 'PUT' });
      if (res.ok) {
        setReloadKey(prev => prev + 1);
        showToast(
          currentSello ? 'Sello de Calidad retirado correctamente.' : 'Sello de Calidad otorgado correctamente.',
          'success'
        );
      } else {
        setErrorMsg('No se pudo actualizar el Sello de Calidad.');
        showToast('No se pudo actualizar el Sello de Calidad.', 'error');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Error de conexión al actualizar el Sello de Calidad.');
      showToast('Error de conexión al actualizar el Sello de Calidad.', 'error');
    }
  };

  const updateEstado = async (appId: number, nuevoEstado: 'ACTIVA' | 'INACTIVA') => {
    if (!user) return;
    setErrorMsg('');
    setUpdatingId(appId);
    try {
      const res = await apiFetch(`${API_URL}/admin/apps/${appId}/estado`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado })
      });
      if (!res.ok) {
        let detail = 'No se pudo actualizar el estado de la aplicación.';
        try {
          const errData = (await res.json()) as { detail?: string };
          if (errData.detail) {
            detail = errData.detail;
          }
        } catch {
          void 0;
        }
        setErrorMsg(detail);
        return;
      }
      setApps(prev =>
        prev.map(item => (item.id === appId ? { ...item, estado: nuevoEstado } : item))
      );
    } catch (err) {
      console.error(err);
      setErrorMsg('Error de conexión al actualizar el estado de la aplicación.');
    } finally {
      setUpdatingId(null);
    }
  };

  const statusCounts: Record<StatusFilter, number> = {
    TODAS: apps.length,
    EN_REVISION: apps.filter(app => app.estado === 'EN_REVISION').length,
    ACTIVA: apps.filter(app => app.estado === 'ACTIVA').length,
    INACTIVA: apps.filter(app => app.estado === 'INACTIVA').length
  };

  const normalizedQuery = searchTerm.toLowerCase();
  const filteredApps = apps.filter(app => {
    const matchesSearch = (app.titulo || '').toLowerCase().includes(normalizedQuery);
    const matchesStatus = statusFilter === 'TODAS' || app.estado === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 8px 0', color: 'white' }}>Moderación de Apps</h1>
          <p style={{ color: '#94A3B8', margin: 0 }}>Gestiona el catálogo, aprueba o suspende publicaciones y otorga insignias de calidad.</p>
        </div>

        <div style={{ position: 'relative', width: '300px' }}>
          <FontAwesomeIcon icon={faSearch} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
          <input
            type="text"
            placeholder="Buscar aplicación..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{ width: '100%', padding: '12px 16px 12px 48px', background: '#111827', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'white', outline: 'none' }}
          />
        </div>
      </div>

      {errorMsg && (
        <div
          className="animate-fade-in"
          style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '12px',
            padding: '12px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            color: '#F87171'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.92rem' }}>
            <FontAwesomeIcon icon={faExclamationCircle} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            style={{ background: 'none', border: 'none', color: '#F87171', cursor: 'pointer', fontSize: '1rem' }}
          >
            <FontAwesomeIcon icon={faTimes} />
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {STATUS_TABS.map(tab => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              style={{
                padding: '8px 16px',
                borderRadius: '10px',
                border: active ? '1px solid #3B82F6' : '1px solid rgba(255,255,255,0.08)',
                background: active ? 'rgba(59,130,246,0.15)' : '#111827',
                color: active ? '#60A5FA' : '#94A3B8',
                fontWeight: 600,
                fontSize: '0.88rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s'
              }}
            >
              <span>{tab.label}</span>
              <span
                style={{
                  background: active ? 'rgba(59,130,246,0.25)' : 'rgba(255,255,255,0.06)',
                  color: active ? '#93C5FD' : '#CBD5E1',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: 700
                }}
              >
                {statusCounts[tab.key]}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingState variant="table" message="Cargando aplicaciones..." />
      ) : (
      <div className="table-scroll-wrapper" style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '16px' }}>
        <table style={{ width: '100%', minWidth: '680px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <th style={{ padding: '16px 24px', color: '#94A3B8', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase' }}>Aplicación</th>
              <th style={{ padding: '16px 24px', color: '#94A3B8', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase' }}>Estado</th>
              <th style={{ padding: '16px 24px', color: '#94A3B8', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase' }}>Precio</th>
              <th style={{ padding: '16px 24px', color: '#94A3B8', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase', textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredApps.length === 0 ? (
              <tr><td colSpan={4} style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>No se encontraron aplicaciones.</td></tr>
            ) : (
              filteredApps.map(app => {
                const badgeStyle = getStatusBadgeStyle(app.estado);
                const isUpdating = updatingId === app.id;
                return (
                  <tr key={app.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '16px 24px' }}>
                      <p style={{ margin: '0 0 4px 0', color: 'white', fontWeight: 600 }}>{app.titulo || 'Sin título'}</p>
                      <p style={{ margin: 0, color: '#64748B', fontSize: '0.85rem' }}>{formatDate(app.fecha_publicacion)}</p>
                    </td>
                    <td style={{ padding: '16px 24px' }}>
                      <span style={{
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: badgeStyle.background,
                        color: badgeStyle.color
                      }}>
                        {app.estado}
                      </span>
                    </td>
                    <td style={{ padding: '16px 24px', color: 'white', fontWeight: 500 }}>
                      Bs. {(app.precio_venta ?? 0).toFixed(2)}
                    </td>
                    <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {app.estado !== 'ACTIVA' ? (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => updateEstado(app.id, 'ACTIVA')}
                            style={{
                              background: 'rgba(16,185,129,0.12)',
                              border: '1px solid rgba(16,185,129,0.45)',
                              color: '#10B981',
                              padding: '8px 14px',
                              borderRadius: '8px',
                              cursor: isUpdating ? 'wait' : 'pointer',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              opacity: isUpdating ? 0.6 : 1,
                              transition: 'all 0.2s'
                            }}
                          >
                            <FontAwesomeIcon icon={faCheckCircle} />
                            Aprobar
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => updateEstado(app.id, 'INACTIVA')}
                            style={{
                              background: 'rgba(239,68,68,0.12)',
                              border: '1px solid rgba(239,68,68,0.45)',
                              color: '#EF4444',
                              padding: '8px 14px',
                              borderRadius: '8px',
                              cursor: isUpdating ? 'wait' : 'pointer',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              opacity: isUpdating ? 0.6 : 1,
                              transition: 'all 0.2s'
                            }}
                          >
                            <FontAwesomeIcon icon={faBan} />
                            Suspender
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleSello(app.id, app.sello_calidad)}
                          style={{
                            background: app.sello_calidad ? 'rgba(16,185,129,0.1)' : 'transparent',
                            border: app.sello_calidad ? '1px solid #10B981' : '1px solid rgba(255,255,255,0.2)',
                            color: app.sello_calidad ? '#10B981' : '#94A3B8',
                            padding: '8px 16px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            transition: 'all 0.2s'
                          }}
                        >
                          <FontAwesomeIcon icon={faShieldHalved} />
                          {app.sello_calidad ? 'Verificado' : 'Otorgar Sello'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      <ConfirmModal
        isOpen={pendingSelloApp !== null}
        title={pendingSelloApp?.currentSello ? 'Retirar Sello de Calidad' : 'Otorgar Sello de Calidad'}
        message={`¿Estás seguro de que deseas ${pendingSelloApp?.currentSello ? 'retirar' : 'otorgar'} el Sello de Calidad a esta aplicación?`}
        confirmText={pendingSelloApp?.currentSello ? 'Retirar Sello' : 'Otorgar Sello'}
        variant={pendingSelloApp?.currentSello ? 'danger' : 'primary'}
        onConfirm={() => {
          void confirmToggleSello();
        }}
        onCancel={() => setPendingSelloApp(null)}
      />
    </div>
  );
};

export default AdminApps;
