import React, { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faClipboardList,
  faFilter,
  faRotateRight,
  faSearch,
  faShieldHalved,
  faFlag
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../../context/AuthContext';
import { API_URL, apiFetch } from '../../config/api';
import LoadingState from '../../components/LoadingState';

interface AuditLogItem {
  id: number;
  admin_id: number;
  admin_nombre: string;
  entidad: string;
  entidad_id: number;
  accion: string;
  motivo: string | null;
  fecha: string;
}

type EntityFilter = 'ALL' | 'aplicacion' | 'reporte';

const formatDateTime = (value?: string | null): string => {
  if (!value) return 'Sin fecha';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Sin fecha';
  return parsed.toLocaleString('es-BO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

const getActionBadgeStyle = (accion: string): { bg: string; color: string } => {
  const upper = accion.toUpperCase();
  if (upper.includes('ACTIVA') || upper.includes('OTORGAR') || upper.includes('RESUELTO')) {
    return { bg: 'rgba(16, 185, 129, 0.14)', color: '#34D399' };
  }
  if (upper.includes('INACTIVA') || upper.includes('REVOCAR') || upper.includes('DESESTIMADO')) {
    return { bg: 'rgba(239, 68, 68, 0.14)', color: '#F87171' };
  }
  if (upper.includes('REVISION')) {
    return { bg: 'rgba(245, 158, 11, 0.14)', color: '#FBBF24' };
  }
  return { bg: 'rgba(59, 130, 246, 0.14)', color: '#60A5FA' };
};

const formatActionLabel = (accion: string): string =>
  accion
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, char => char.toUpperCase());

const AdminAudit: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState(false);

  const requestKey = userId !== null ? `${userId}:${reloadKey}` : null;
  const loading = requestKey !== null && loadedKey !== requestKey;

  useEffect(() => {
    if (!requestKey) {
      return;
    }

    let isCancelled = false;

    const loadAuditLogs = async () => {
      try {
        const res = await apiFetch(`${API_URL}/admin/auditoria`);
        if (!res.ok) {
          throw new Error('Error al consultar auditoría');
        }
        const data = (await res.json()) as unknown;
        if (!isCancelled) {
          setLogs(Array.isArray(data) ? (data as AuditLogItem[]) : []);
          setFetchError(false);
        }
      } catch (err) {
        console.error(err);
        if (!isCancelled) {
          setLogs([]);
          setFetchError(true);
        }
      } finally {
        if (!isCancelled) {
          setLoadedKey(requestKey);
        }
      }
    };

    void loadAuditLogs();

    return () => {
      isCancelled = true;
    };
  }, [requestKey]);

  const filteredLogs = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return logs.filter(item => {
      const matchesEntity = entityFilter === 'ALL' || item.entidad === entityFilter;
      if (!matchesEntity) return false;
      if (!query) return true;
      const haystack = [
        item.admin_nombre,
        item.accion,
        item.entidad,
        String(item.entidad_id),
        item.motivo ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [logs, entityFilter, searchTerm]);

  const totalAppsActions = logs.filter(item => item.entidad === 'aplicacion').length;
  const totalReportsActions = logs.filter(item => item.entidad === 'reporte').length;

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '28px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 8px 0', color: 'white' }}>
            Bitácora de Auditoría
          </h1>
          <p style={{ color: '#94A3B8', margin: 0 }}>
            Historial trazable de moderación, sellos de calidad y resolución de reportes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReloadKey(prev => prev + 1)}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.1)',
            background: '#111827',
            color: '#E2E8F0',
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <FontAwesomeIcon icon={faRotateRight} spin={loading} />
          Actualizar
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '18px 20px' }}>
          <p style={{ margin: '0 0 6px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
            Total de registros
          </p>
          <p style={{ margin: 0, color: 'white', fontSize: '1.65rem', fontWeight: 800 }}>
            {logs.length}
          </p>
        </div>
        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '18px 20px' }}>
          <p style={{ margin: '0 0 6px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
            Acciones sobre aplicaciones
          </p>
          <p style={{ margin: 0, color: '#60A5FA', fontSize: '1.65rem', fontWeight: 800 }}>
            {totalAppsActions}
          </p>
        </div>
        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '18px 20px' }}>
          <p style={{ margin: '0 0 6px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
            Acciones sobre reportes
          </p>
          <p style={{ margin: 0, color: '#FBBF24', fontSize: '1.65rem', fontWeight: 800 }}>
            {totalReportsActions}
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          background: '#111827',
          border: '1px solid rgba(255,255,255,0.05)',
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
          <FontAwesomeIcon
            icon={faSearch}
            style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#64748B',
            }}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Buscar por administrador, acción, ID o motivo..."
            aria-label="Buscar registros de auditoría"
            style={{
              width: '100%',
              padding: '10px 14px 10px 40px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.1)',
              background: '#0B0F19',
              color: 'white',
              fontSize: '0.9rem',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <FontAwesomeIcon icon={faFilter} style={{ color: '#64748B', marginRight: '4px' }} />
          {([
            { id: 'ALL', label: 'Todas' },
            { id: 'aplicacion', label: 'Aplicaciones' },
            { id: 'reporte', label: 'Reportes' },
          ] as const).map(option => {
            const active = entityFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setEntityFilter(option.id)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '999px',
                  border: active ? '1px solid #3B82F6' : '1px solid rgba(255,255,255,0.1)',
                  background: active ? 'rgba(59,130,246,0.18)' : 'transparent',
                  color: active ? '#60A5FA' : '#94A3B8',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <LoadingState variant="table" message="Cargando bitácora de auditoría..." />
      ) : fetchError ? (
        <div
          style={{
            background: '#111827',
            border: '1px solid rgba(239,68,68,0.25)',
            borderRadius: '16px',
            padding: '40px',
            textAlign: 'center',
            color: '#F87171',
          }}
        >
          No se pudo cargar la bitácora de auditoría. Intenta actualizar nuevamente.
        </div>
      ) : filteredLogs.length === 0 ? (
        <div
          style={{
            background: '#111827',
            border: '1px solid rgba(255,255,255,0.05)',
            borderRadius: '16px',
            padding: '48px',
            textAlign: 'center',
            color: '#64748B',
          }}
        >
          <FontAwesomeIcon icon={faClipboardList} style={{ fontSize: '42px', marginBottom: '14px', color: '#475569' }} />
          <h3 style={{ margin: '0 0 8px 0', color: 'white' }}>Sin registros coincidentes</h3>
          <p style={{ margin: 0 }}>
            {logs.length === 0
              ? 'Aún no se han registrado acciones administrativas.'
              : 'Prueba limpiando los filtros o usando otro término de búsqueda.'}
          </p>
        </div>
      ) : (
        <div
          className="table-scroll-container"
          style={{
            background: '#111827',
            border: '1px solid rgba(255,255,255,0.05)',
            borderRadius: '16px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '760px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', textAlign: 'left', color: '#94A3B8', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <th style={{ padding: '16px 20px' }}>Fecha</th>
                <th style={{ padding: '16px 20px' }}>Administrador</th>
                <th style={{ padding: '16px 20px' }}>Entidad</th>
                <th style={{ padding: '16px 20px' }}>Acción</th>
                <th style={{ padding: '16px 20px' }}>Motivo / Detalle</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => {
                const badge = getActionBadgeStyle(log.accion);
                const isApp = log.entidad === 'aplicacion';
                return (
                  <tr
                    key={log.id}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      color: '#E2E8F0',
                      fontSize: '0.9rem',
                    }}
                  >
                    <td style={{ padding: '16px 20px', color: '#94A3B8', whiteSpace: 'nowrap' }}>
                      {formatDateTime(log.fecha)}
                    </td>
                    <td style={{ padding: '16px 20px', fontWeight: 600, color: 'white' }}>
                      {log.admin_nombre}
                    </td>
                    <td style={{ padding: '16px 20px', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          background: isApp ? 'rgba(59,130,246,0.12)' : 'rgba(245,158,11,0.12)',
                          color: isApp ? '#93C5FD' : '#FCD34D',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                        }}
                      >
                        <FontAwesomeIcon icon={isApp ? faShieldHalved : faFlag} />
                        {isApp ? 'Aplicación' : 'Reporte'} #{log.entidad_id}
                      </span>
                    </td>
                    <td style={{ padding: '16px 20px', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '4px 12px',
                          borderRadius: '999px',
                          background: badge.bg,
                          color: badge.color,
                          fontSize: '0.78rem',
                          fontWeight: 700,
                        }}
                      >
                        {formatActionLabel(log.accion)}
                      </span>
                    </td>
                    <td style={{ padding: '16px 20px', color: log.motivo ? '#CBD5E1' : '#64748B' }}>
                      {log.motivo || 'Sin observaciones adicionales'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminAudit;
