import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faUsers,
  faBox,
  faDollarSign,
  faChartPie,
  faShieldHalved,
  faMicrochip,
  faRobot,
  faBookOpen,
} from '@fortawesome/free-solid-svg-icons';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LabelList,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { API_URL, apiFetch } from '../../config/api';
import LoadingState from '../../components/LoadingState';

interface AdminStats {
  ingresos_totales: number;
  tasa_actividad?: number;
  usuarios: {
    total: number;
    compradores: number;
    vendedores: number;
  };
  apps: {
    total: number;
    activas: number;
    en_revision: number;
  };
  ia?: {
    apps_grado_a: number;
    total_auditorias: number;
    puntaje_promedio_ast: number;
    consultas_busqueda_ia: number;
    mensajes_chat_rag: number;
    manuales_generados: number;
  };
}

interface ChartEntry {
  name: string;
  value: number;
  color: string;
}

interface KpiItem {
  title: string;
  value: string | number;
  icon: IconDefinition;
  color: string;
}

const adminTooltipStyle: React.CSSProperties = {
  background: '#1E293B',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '10px',
  color: '#F8FAFC',
  fontSize: '0.85rem',
};

const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loading = userId !== null && loadedUserId !== userId;

  useEffect(() => {
    if (userId === null) {
      return;
    }

    let isCancelled = false;

    const loadStats = async () => {
      try {
        const res = await apiFetch(`${API_URL}/admin/stats`);
        if (!res.ok) {
          throw new Error('No se pudieron cargar las estadísticas globales.');
        }
        const data = (await res.json()) as AdminStats;
        if (!isCancelled) {
          setError('');
          setStats(data);
        }
      } catch (err: unknown) {
        console.error(err);
        if (!isCancelled) {
          setStats(null);
          setError(err instanceof Error ? err.message : 'Error al cargar las estadísticas.');
        }
      } finally {
        if (!isCancelled) {
          setLoadedUserId(userId);
        }
      }
    };

    void loadStats();

    return () => {
      isCancelled = true;
    };
  }, [userId]);

  if (loading) {
    return <LoadingState variant="dashboard" message="Cargando estadísticas globales..." />;
  }

  if (error || !stats) {
    return <div style={{ color: '#F87171' }}>{error || 'No hay estadísticas disponibles.'}</div>;
  }

  const adminCount = Math.max(
    0,
    stats.usuarios.total - stats.usuarios.compradores - stats.usuarios.vendedores
  );
  const pieData: ChartEntry[] = [
    { name: 'Compradores', value: stats.usuarios.compradores, color: '#3B82F6' },
    { name: 'Vendedores', value: stats.usuarios.vendedores, color: '#8B5CF6' },
    ...(adminCount > 0 ? [{ name: 'Administradores', value: adminCount, color: '#10B981' }] : []),
  ];

  const totalPieUsers = pieData.reduce((acc, item) => acc + item.value, 0);

  const appsData: ChartEntry[] = [
    { name: 'Activas', value: stats.apps.activas, color: '#10B981' },
    { name: 'En Revisión', value: stats.apps.en_revision, color: '#F59E0B' },
  ];

  const kpiCards: KpiItem[] = [
    { title: 'Ingresos Totales', value: `Bs. ${(stats.ingresos_totales ?? 0).toFixed(2)}`, icon: faDollarSign, color: '#10B981' },
    { title: 'Total Usuarios', value: stats.usuarios.total, icon: faUsers, color: '#3B82F6' },
    { title: 'Total Aplicaciones', value: stats.apps.total, icon: faBox, color: '#8B5CF6' },
    { title: 'Tasa de Actividad', value: `${(stats.tasa_actividad ?? 0).toFixed(1)}%`, icon: faChartPie, color: '#F59E0B' },
  ];

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 8px 0', color: 'white' }}>Panel de Control</h1>
        <p style={{ color: '#94A3B8', margin: 0 }}>Bienvenido al centro de mando del Marketplace.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '18px', marginBottom: '32px' }}>
        {kpiCards.map(kpi => (
          <div
            key={kpi.title}
            style={{
              background: '#111827',
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: '16px',
              padding: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: `${kpi.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <FontAwesomeIcon icon={kpi.icon} style={{ fontSize: '20px', color: kpi.color }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: '0 0 4px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>{kpi.title}</p>
              <p className="font-mono" style={{ margin: 0, color: 'white', fontSize: '1.4rem', fontWeight: 800, whiteSpace: 'nowrap' }}>
                {kpi.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-charts-grid">
        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '24px' }}>
          <h3 style={{ color: 'white', margin: '0 0 6px 0', fontSize: '1.1rem' }}>Distribución de Usuarios</h3>
          <p style={{ color: '#64748B', margin: '0 0 20px 0', fontSize: '0.84rem' }}>
            Proporción de cuentas activas por rol comercial.
          </p>

          <div style={{ position: 'relative', height: '240px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={98}
                  paddingAngle={4}
                  cornerRadius={6}
                  dataKey="value"
                  stroke="none"
                  animationDuration={400}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={adminTooltipStyle}
                  formatter={(value) => [Number(value ?? 0), 'Usuarios']}
                />
              </PieChart>
            </ResponsiveContainer>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94A3B8', fontWeight: 600 }}>
                Total
              </span>
              <span className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white' }}>
                {stats.usuarios.total}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
            {pieData.map(item => {
              const pct = totalPieUsers > 0 ? Math.round((item.value / totalPieUsers) * 100) : 0;
              return (
                <div key={item.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: '5px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#E2E8F0', fontWeight: 600 }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-mono" style={{ color: '#94A3B8', fontWeight: 600 }}>
                      {item.value} ({pct}%)
                    </span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', background: item.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '24px' }}>
          <h3 style={{ color: 'white', margin: '0 0 6px 0', fontSize: '1.1rem' }}>Estado de Aplicaciones</h3>
          <p style={{ color: '#64748B', margin: '0 0 20px 0', fontSize: '0.84rem' }}>
            Cantidad de proyectos publicados frente a pendientes de moderación.
          </p>

          <div style={{ height: '300px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={appsData} margin={{ top: 24, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="name" stroke="#94A3B8" axisLine={false} tickLine={false} fontSize={12} />
                <YAxis stroke="#94A3B8" axisLine={false} tickLine={false} allowDecimals={false} fontSize={12} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={adminTooltipStyle}
                  formatter={(value) => [Number(value ?? 0), 'Aplicaciones']}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={72} animationDuration={400}>
                  {appsData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="value"
                    position="top"
                    style={{ fill: '#E2E8F0', fontSize: '12px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {stats.ia && (
        <div style={{ marginTop: '32px' }}>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'white', margin: '0 0 16px 0' }}>
            Rendimiento e Impacto de la IA
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '18px' }}>
            <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(245,158,11,0.14)', color: '#FBBF24', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FontAwesomeIcon icon={faShieldHalved} style={{ fontSize: '20px' }} />
              </div>
              <div>
                <p style={{ margin: '0 0 4px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>Apps Sello Grado A</p>
                <p className="font-mono" style={{ margin: 0, color: 'white', fontSize: '1.45rem', fontWeight: 800 }}>
                  {stats.ia.apps_grado_a}
                </p>
              </div>
            </div>

            <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16,185,129,0.14)', color: '#34D399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FontAwesomeIcon icon={faMicrochip} style={{ fontSize: '20px' }} />
              </div>
              <div>
                <p style={{ margin: '0 0 4px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>Auditorías AST ({stats.ia.total_auditorias})</p>
                <p className="font-mono" style={{ margin: 0, color: 'white', fontSize: '1.45rem', fontWeight: 800 }}>
                  {stats.ia.puntaje_promedio_ast}/100
                </p>
              </div>
            </div>

            <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(139,92,246,0.14)', color: '#A78BFA', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FontAwesomeIcon icon={faRobot} style={{ fontSize: '20px' }} />
              </div>
              <div>
                <p style={{ margin: '0 0 4px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>Búsquedas IA / Chats RAG</p>
                <p className="font-mono" style={{ margin: 0, color: 'white', fontSize: '1.45rem', fontWeight: 800 }}>
                  {stats.ia.consultas_busqueda_ia} / {stats.ia.mensajes_chat_rag}
                </p>
              </div>
            </div>

            <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '14px', padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59,130,246,0.14)', color: '#60A5FA', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FontAwesomeIcon icon={faBookOpen} style={{ fontSize: '20px' }} />
              </div>
              <div>
                <p style={{ margin: '0 0 4px 0', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>Manuales IA Generados</p>
                <p className="font-mono" style={{ margin: 0, color: 'white', fontSize: '1.45rem', fontWeight: 800 }}>
                  {stats.ia.manuales_generados}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
