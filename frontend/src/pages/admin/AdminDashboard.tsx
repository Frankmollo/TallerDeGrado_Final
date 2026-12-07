import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faUsers, faBox, faDollarSign, faChartPie } from '@fortawesome/free-solid-svg-icons';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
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

  const pieData: ChartEntry[] = [
    { name: 'Compradores', value: stats.usuarios.compradores, color: '#3B82F6' },
    { name: 'Vendedores', value: stats.usuarios.vendedores, color: '#8B5CF6' }
  ];

  const appsData: ChartEntry[] = [
    { name: 'Activas', value: stats.apps.activas, color: '#10B981' },
    { name: 'En Revisión', value: stats.apps.en_revision, color: '#F59E0B' }
  ];

  const kpiCards: KpiItem[] = [
    { title: 'Ingresos Totales', value: `Bs. ${(stats.ingresos_totales ?? 0).toFixed(2)}`, icon: faDollarSign, color: '#10B981' },
    { title: 'Total Usuarios', value: stats.usuarios.total, icon: faUsers, color: '#3B82F6' },
    { title: 'Total Aplicaciones', value: stats.apps.total, icon: faBox, color: '#8B5CF6' },
    { title: 'Tasa de Actividad', value: `${(stats.tasa_actividad ?? 0).toFixed(1)}%`, icon: faChartPie, color: '#F59E0B' }
  ];

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 8px 0', color: 'white' }}>Panel de Control</h1>
        <p style={{ color: '#94A3B8', margin: 0 }}>Bienvenido al centro de mando del Marketplace.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px', marginBottom: '32px' }}>
        {kpiCards.map(kpi => (
          <div
            key={kpi.title}
            style={{
              background: '#111827',
              border: '1px solid rgba(255,255,255,0.05)',
              borderRadius: '16px',
              padding: '24px',
              display: 'flex',
              alignItems: 'center',
              gap: '20px',
              boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)'
            }}
          >
            <div style={{ width: '56px', height: '56px', borderRadius: '12px', background: `${kpi.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FontAwesomeIcon icon={kpi.icon} style={{ fontSize: '24px', color: kpi.color }} />
            </div>
            <div>
              <p style={{ margin: '0 0 4px 0', color: '#64748B', fontSize: '0.85rem', fontWeight: 600 }}>{kpi.title}</p>
              <p style={{ margin: 0, color: 'white', fontSize: '1.75rem', fontWeight: 800 }}>{kpi.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-charts-grid">
        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '16px', padding: '24px' }}>
          <h3 style={{ color: 'white', margin: '0 0 24px 0', fontSize: '1.1rem' }}>Distribución de Usuarios</h3>
          <div style={{ height: '300px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={80} outerRadius={110} paddingAngle={5} dataKey="value">
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: '#1F2937', border: 'none', borderRadius: '8px', color: 'white' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '24px' }}>
            {pieData.map(item => (
              <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#94A3B8', fontSize: '0.9rem' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '4px', background: item.color }}></div>
                {item.name} ({item.value})
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: '#111827', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '16px', padding: '24px' }}>
          <h3 style={{ color: 'white', margin: '0 0 24px 0', fontSize: '1.1rem' }}>Estado de Aplicaciones</h3>
          <div style={{ height: '300px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={appsData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#64748B" axisLine={false} tickLine={false} />
                <YAxis stroke="#64748B" axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.02)' }} contentStyle={{ background: '#1F2937', border: 'none', borderRadius: '8px', color: 'white' }} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {appsData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
