import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faDollarSign,
  faShoppingCart,
  faChartLine,
  faBoxOpen,
  faChartColumn,
  faChartArea,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';
import { API_URL, apiFetch } from '../config/api';
import LoadingState from '../components/LoadingState';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface Venta {
  id_venta: number;
  fecha: string;
  monto: number;
  app_titulo: string;
  comprador: string;
}

interface DashboardData {
  ventas_totales: number;
  cantidad_ventas: number;
  tasa_conversion?: number;
  historial: Venta[];
}

interface MonthlySalesPoint {
  name: string;
  Ventas: number;
}

interface TopAppPoint {
  name: string;
  Ingresos: number;
}

interface CategorySalesPoint {
  name: string;
  value: number;
}

interface SalesMetrics {
  ventas_mensuales: MonthlySalesPoint[];
  top_apps: TopAppPoint[];
  ventas_por_categoria: CategorySalesPoint[];
}

const TOP_APPS_PALETTE = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b'];
const CATEGORY_PALETTE = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'];

const MONTH_ES_MAP: Record<string, string> = {
  Jan: 'Ene',
  Feb: 'Feb',
  Mar: 'Mar',
  Apr: 'Abr',
  May: 'May',
  Jun: 'Jun',
  Jul: 'Jul',
  Aug: 'Ago',
  Sep: 'Sep',
  Oct: 'Oct',
  Nov: 'Nov',
  Dec: 'Dic',
};

const translateMonth = (label: string): string => MONTH_ES_MAP[label] ?? label;

const formatCompactBs = (value: number): string => {
  if (value <= 0) return '';
  if (value >= 1000) return `Bs. ${(value / 1000).toFixed(1)}k`;
  return `Bs. ${Math.round(value)}`;
};

const tooltipStyle: React.CSSProperties = {
  backgroundColor: 'var(--surface-color)',
  border: '1px solid var(--border-color)',
  borderRadius: '12px',
  color: 'var(--text-primary)',
  boxShadow: 'var(--card-shadow)',
  fontSize: '0.85rem',
};

const SalesDashboard: React.FC = () => {
  const { user } = useAuth();
  const sellerId = user && user.rol === 'VENDEDOR' ? user.id : null;
  const [data, setData] = useState<DashboardData | null>(null);
  const [metrics, setMetrics] = useState<SalesMetrics | null>(null);
  const [loading, setLoading] = useState(sellerId !== null);
  const [rangeMode, setRangeMode] = useState<'6M' | '12M'>('6M');
  const [chartType, setChartType] = useState<'bar' | 'area'>('bar');

  useEffect(() => {
    if (sellerId === null) {
      return;
    }

    let isCancelled = false;

    const loadDashboard = async () => {
      try {
        const [ventasRes, metricasRes] = await Promise.all([
          apiFetch(`${API_URL}/dashboard/ventas/${sellerId}`),
          apiFetch(`${API_URL}/dashboard/metricas/${sellerId}`),
        ]);

        const ventasData: DashboardData | null = ventasRes.ok ? await ventasRes.json() : null;
        const metricasData: SalesMetrics | null = metricasRes.ok ? await metricasRes.json() : null;

        if (!isCancelled) {
          setData(ventasData);
          setMetrics(metricasData);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void loadDashboard();

    return () => {
      isCancelled = true;
    };
  }, [sellerId]);

  const localizedMonthlySales = useMemo(() => {
    const raw = metrics?.ventas_mensuales ?? [];
    const mapped = raw.map(item => ({
      ...item,
      name: translateMonth(item.name),
    }));
    if (rangeMode === '6M' && mapped.length > 6) {
      return mapped.slice(-6);
    }
    return mapped;
  }, [metrics, rangeMode]);

  const periodTotal = useMemo(
    () => localizedMonthlySales.reduce((acc, item) => acc + Number(item.Ventas || 0), 0),
    [localizedMonthlySales]
  );

  const bestMonth = useMemo(() => {
    if (localizedMonthlySales.length === 0) return null;
    return localizedMonthlySales.reduce((best, item) => (item.Ventas > best.Ventas ? item : best));
  }, [localizedMonthlySales]);

  if (!user || user.rol !== 'VENDEDOR') return <Navigate to="/marketplace" />;

  if (loading) {
    return (
      <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
        <LoadingState variant="dashboard" message="Cargando panel de ventas..." />
      </div>
    );
  }

  const ventasTotales = data?.ventas_totales || 0;
  const cantidadVentas = data?.cantidad_ventas || 0;
  const tasaConversion = data?.tasa_conversion ?? 0;
  const historial = data?.historial || [];
  const topApps = metrics?.top_apps || [];
  const categorySales = metrics?.ventas_por_categoria || [];

  const topAppsTotal = topApps.reduce((acc, app) => acc + Number(app.Ingresos || 0), 0);
  const categoryTotal = categorySales.reduce((acc, cat) => acc + Number(cat.value || 0), 0);

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '8px' }}>Dashboard de Ventas</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '40px' }}>
        Monitorea el rendimiento comercial de tu portafolio.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: '24px',
          marginBottom: '40px',
        }}
      >
        <div className="glass-card animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div style={{ padding: '16px', background: 'rgba(59, 130, 246, 0.12)', borderRadius: '12px', color: 'var(--primary)' }}>
            <FontAwesomeIcon icon={faDollarSign} size="2x" style={{ width: '32px', textAlign: 'center' }} />
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '4px' }}>Ingresos Totales</p>
            <h2 className="font-mono" style={{ fontSize: '1.75rem', margin: 0 }}>
              Bs. {ventasTotales.toFixed(2)}
            </h2>
          </div>
        </div>

        <div className="glass-card animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '20px', animationDelay: '0.1s' }}>
          <div style={{ padding: '16px', background: 'rgba(16, 185, 129, 0.12)', borderRadius: '12px', color: 'var(--success)' }}>
            <FontAwesomeIcon icon={faShoppingCart} size="2x" style={{ width: '32px', textAlign: 'center' }} />
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '4px' }}>Aplicaciones Vendidas</p>
            <h2 className="font-mono" style={{ fontSize: '1.75rem', margin: 0 }}>
              {cantidadVentas}
            </h2>
          </div>
        </div>

        <div className="glass-card animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '20px', animationDelay: '0.2s' }}>
          <div style={{ padding: '16px', background: 'rgba(139, 92, 246, 0.12)', borderRadius: '12px', color: 'var(--accent)' }}>
            <FontAwesomeIcon icon={faChartLine} size="2x" style={{ width: '32px', textAlign: 'center' }} />
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '4px' }}>Tasa de Conversión</p>
            <h2 className="font-mono" style={{ fontSize: '1.75rem', margin: 0 }}>
              {`${tasaConversion.toFixed(1)}%`}
            </h2>
          </div>
        </div>
      </div>

      <div className="admin-charts-grid" style={{ marginBottom: '40px' }}>
        <div className="glass-card animate-fade-in" style={{ animationDelay: '0.3s' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '12px',
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '16px',
              marginBottom: '20px',
            }}
          >
            <div>
              <h3 style={{ margin: '0 0 6px 0' }}>Ingresos Mensuales</h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Periodo:{' '}
                <strong className="font-mono" style={{ color: 'var(--primary)' }}>
                  Bs. {periodTotal.toFixed(2)}
                </strong>
                {bestMonth && bestMonth.Ventas > 0 && (
                  <>
                    {' '}· Mejor mes:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{bestMonth.name}</strong>
                  </>
                )}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  padding: '3px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-color)',
                }}
              >
                {(['6M', '12M'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setRangeMode(mode)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '7px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      background: rangeMode === mode ? 'var(--primary)' : 'transparent',
                      color: rangeMode === mode ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'inline-flex',
                  padding: '3px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-color)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setChartType('bar')}
                  aria-label="Ver gráfico de barras"
                  title="Barras"
                  style={{
                    padding: '5px 9px',
                    borderRadius: '7px',
                    fontSize: '0.8rem',
                    background: chartType === 'bar' ? 'var(--primary)' : 'transparent',
                    color: chartType === 'bar' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <FontAwesomeIcon icon={faChartColumn} />
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('area')}
                  aria-label="Ver gráfico de área"
                  title="Área"
                  style={{
                    padding: '5px 9px',
                    borderRadius: '7px',
                    fontSize: '0.8rem',
                    background: chartType === 'area' ? 'var(--primary)' : 'transparent',
                    color: chartType === 'area' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <FontAwesomeIcon icon={faChartArea} />
                </button>
              </div>
            </div>
          </div>

          <div style={{ height: 300, width: '100%' }}>
            {localizedMonthlySales.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'bar' ? (
                  <BarChart data={localizedMonthlySales} margin={{ top: 24, right: 12, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesBarGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity={1} />
                        <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.85} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-secondary)" axisLine={false} tickLine={false} fontSize={12} />
                    <YAxis
                      stroke="var(--text-secondary)"
                      axisLine={false}
                      tickLine={false}
                      fontSize={12}
                      width={64}
                      tickFormatter={(val: number) => `Bs.${val}`}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }}
                      contentStyle={tooltipStyle}
                      formatter={(value) => [`Bs. ${Number(value ?? 0).toFixed(2)}`, 'Ingresos']}
                    />
                    <Bar dataKey="Ventas" fill="url(#salesBarGradient)" radius={[8, 8, 0, 0]} maxBarSize={44} animationDuration={400}>
                      <LabelList
                        dataKey="Ventas"
                        position="top"
                        formatter={(val) => formatCompactBs(Number(val ?? 0))}
                        style={{ fill: 'var(--text-secondary)', fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                ) : (
                  <AreaChart data={localizedMonthlySales} margin={{ top: 20, right: 12, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesAreaGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-secondary)" axisLine={false} tickLine={false} fontSize={12} />
                    <YAxis
                      stroke="var(--text-secondary)"
                      axisLine={false}
                      tickLine={false}
                      fontSize={12}
                      width={64}
                      tickFormatter={(val: number) => `Bs.${val}`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => [`Bs. ${Number(value ?? 0).toFixed(2)}`, 'Ingresos']}
                    />
                    <Area
                      type="monotone"
                      dataKey="Ventas"
                      stroke="#3b82f6"
                      strokeWidth={3}
                      fill="url(#salesAreaGradient)"
                      animationDuration={400}
                      activeDot={{ r: 6, fill: '#8b5cf6', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-secondary)' }}>
                No hay datos suficientes para el gráfico.
              </div>
            )}
          </div>
        </div>

        <div className="glass-card animate-fade-in" style={{ animationDelay: '0.4s' }}>
          <div
            style={{
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '16px',
              marginBottom: '18px',
            }}
          >
            <h3 style={{ margin: '0 0 6px 0' }}>Top 3 Aplicaciones Más Vendidas</h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Participación de ingresos entre tus aplicaciones líderes.
            </p>
          </div>

          {topApps.length > 0 ? (
            <>
              <div style={{ position: 'relative', height: 220, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={topApps}
                      cx="50%"
                      cy="50%"
                      innerRadius={64}
                      outerRadius={92}
                      paddingAngle={4}
                      cornerRadius={6}
                      dataKey="Ingresos"
                      stroke="none"
                      animationDuration={400}
                    >
                      {topApps.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={TOP_APPS_PALETTE[index % TOP_APPS_PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => [`Bs. ${Number(value ?? 0).toFixed(2)}`, 'Ingresos']}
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
                  <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Top 3
                  </span>
                  <span className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Bs. {topAppsTotal.toFixed(0)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
                {topApps.map((app, idx) => {
                  const pct = topAppsTotal > 0 ? Math.round((app.Ingresos / topAppsTotal) * 100) : 0;
                  const color = TOP_APPS_PALETTE[idx % TOP_APPS_PALETTE.length];
                  return (
                    <div key={`${app.name}-${idx}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '5px', fontSize: '0.86rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', fontWeight: 600, minWidth: 0 }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: color, flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.name}</span>
                        </span>
                        <span className="font-mono" style={{ color: 'var(--text-secondary)', fontWeight: 600, flexShrink: 0 }}>
                          Bs. {app.Ingresos.toFixed(2)} · {pct}%
                        </span>
                      </div>
                      <div style={{ height: '6px', borderRadius: '999px', background: 'var(--border-color)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', backgroundColor: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 240, color: 'var(--text-secondary)' }}>
              No hay suficientes ventas.
            </div>
          )}
        </div>
      </div>

      <div style={{ marginBottom: '40px' }}>
        <div className="glass-card animate-fade-in" style={{ animationDelay: '0.45s' }}>
          <div
            style={{
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '16px',
              marginBottom: '20px',
            }}
          >
            <h3 style={{ margin: '0 0 6px 0' }}>Ventas por Categoría</h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Distribución de ingresos acumulados por categoría de software.
            </p>
          </div>

          {categorySales.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '28px', alignItems: 'center' }}>
              <div style={{ position: 'relative', height: 260, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySales}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={104}
                      paddingAngle={4}
                      cornerRadius={6}
                      dataKey="value"
                      stroke="none"
                      animationDuration={400}
                    >
                      {categorySales.map((_, index) => (
                        <Cell key={`cell-cat-${index}`} fill={CATEGORY_PALETTE[index % CATEGORY_PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => [`Bs. ${Number(value ?? 0).toFixed(2)}`, 'Ingresos']}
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
                  <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Total
                  </span>
                  <span className="font-mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Bs. {categoryTotal.toFixed(0)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {categorySales.map((cat, idx) => {
                  const pct = categoryTotal > 0 ? Math.round((cat.value / categoryTotal) * 100) : 0;
                  const color = CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
                  return (
                    <div key={`${cat.name}-${idx}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '6px', fontSize: '0.9rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', fontWeight: 600 }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: color, flexShrink: 0 }} />
                          {cat.name}
                        </span>
                        <span className="font-mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                          Bs. {cat.value.toFixed(2)} ({pct}%)
                        </span>
                      </div>
                      <div style={{ height: '7px', borderRadius: '999px', background: 'var(--border-color)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', backgroundColor: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 220, color: 'var(--text-secondary)' }}>
              No hay suficientes ventas categorizadas.
            </div>
          )}
        </div>
      </div>

      <div className="glass-card animate-fade-in" style={{ padding: 0, overflow: 'hidden', animationDelay: '0.5s' }}>
        <h3 style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', margin: 0 }}>Últimas Transacciones</h3>

        {historial.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center' }}>
            <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '40px', color: 'var(--text-secondary)', marginBottom: '16px' }} />
            <p style={{ color: 'var(--text-secondary)' }}>Aún no tienes ventas registradas.</p>
          </div>
        ) : (
          <div className="table-scroll-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
              <thead>
                <tr style={{ background: 'var(--surface-hover)' }}>
                  <th style={{ padding: '16px 24px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.9rem' }}>Fecha</th>
                  <th style={{ padding: '16px 24px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.9rem' }}>Aplicación</th>
                  <th style={{ padding: '16px 24px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.9rem' }}>Comprador</th>
                  <th style={{ padding: '16px 24px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.9rem' }}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {historial.map(venta => (
                  <tr
                    key={venta.id_venta}
                    style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.2s' }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-hover)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <td style={{ padding: '16px 24px', fontSize: '0.9rem' }}>
                      {new Date(venta.fecha).toLocaleDateString('es-BO', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '16px 24px', fontWeight: 600, color: 'var(--text-primary)' }}>{venta.app_titulo}</td>
                    <td style={{ padding: '16px 24px', color: 'var(--text-secondary)' }}>{venta.comprador}</td>
                    <td className="font-mono" style={{ padding: '16px 24px', color: 'var(--success)', fontWeight: 700 }}>
                      Bs. {venta.monto.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SalesDashboard;
