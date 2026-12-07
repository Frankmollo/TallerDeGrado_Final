import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faAward,
  faBoxOpen,
  faCode,
  faCrown,
  faStar,
  faArrowRight,
} from '@fortawesome/free-solid-svg-icons';
import { API_BASE, API_URL, resolveMediaUrl } from '../config/api';
import LoadingState from '../components/LoadingState';

interface DeveloperAppItem {
  id: number;
  titulo: string;
  descripcion: string;
  tecnologia: string;
  precio_venta: number;
  sello_calidad: boolean;
  promedio_resenas: number;
  imagenes_urls?: string | null;
  imagenes?: { id: number; url: string; orden: number; es_principal: boolean }[];
}

interface DeveloperProfileData {
  desarrollador: {
    id: number;
    nombre: string;
    descripcion: string | null;
    foto_url: string | null;
    plan_suscripcion: string;
    fecha_registro: string | null;
  };
  metricas: {
    total_apps: number;
    apps_grado_a: number;
    promedio_resenas: number;
  };
  aplicaciones: DeveloperAppItem[];
}

const buildAvatarUrl = (fotoUrl?: string | null): string | null => {
  if (!fotoUrl) return null;
  if (fotoUrl.startsWith('http://') || fotoUrl.startsWith('https://')) return fotoUrl;
  return `${API_BASE}${fotoUrl}`;
};

const getInitials = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

const getCoverUrl = (app: DeveloperAppItem): string | null => {
  if (app.imagenes && app.imagenes.length > 0) {
    const primary = app.imagenes.find(img => img.es_principal) ?? app.imagenes[0];
    return resolveMediaUrl(primary.url);
  }
  if (app.imagenes_urls) {
    try {
      const parsed = JSON.parse(app.imagenes_urls) as unknown;
      if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
        return resolveMediaUrl(parsed[0]);
      }
    } catch {
      return resolveMediaUrl(app.imagenes_urls.split(',')[0]?.trim());
    }
  }
  return null;
};

const DeveloperProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<DeveloperProfileData | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const loading = Boolean(id) && loadedId !== id;

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const loadDeveloper = async () => {
      try {
        const res = await fetch(`${API_URL}/apps/developer/${id}`);
        if (!res.ok) {
          if (!cancelled) {
            setProfile(null);
            setNotFound(true);
          }
          return;
        }
        const data = (await res.json()) as DeveloperProfileData;
        if (!cancelled) {
          setProfile(data);
          setNotFound(false);
        }
      } catch {
        if (!cancelled) {
          setProfile(null);
          setNotFound(true);
        }
      } finally {
        if (!cancelled) {
          setLoadedId(id);
        }
      }
    };

    void loadDeveloper();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
        <LoadingState variant="cards" message="Cargando perfil del desarrollador..." />
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="container" style={{ padding: '80px 24px', textAlign: 'center', flex: 1 }}>
        <h2 style={{ marginBottom: '12px' }}>Desarrollador no encontrado</h2>
        <Link to="/marketplace" className="btn btn-primary">
          Volver al Marketplace
        </Link>
      </div>
    );
  }

  const { desarrollador, metricas, aplicaciones } = profile;
  const avatarSrc = buildAvatarUrl(desarrollador.foto_url);

  return (
    <div className="container animate-fade-in" style={{ padding: '40px 24px 80px', flex: 1 }}>
      <Link
        to="/marketplace"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          color: 'var(--text-secondary)',
          marginBottom: '24px',
          fontWeight: 500,
        }}
      >
        <FontAwesomeIcon icon={faArrowLeft} /> Volver al Marketplace
      </Link>

      <div className="info-page-card" style={{ marginBottom: '36px', display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flex: '1 1 320px' }}>
          <div
            style={{
              width: '84px',
              height: '84px',
              borderRadius: '50%',
              background: 'var(--gradient)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: '1.8rem',
              fontWeight: 800,
              overflow: 'hidden',
              flexShrink: 0,
              border: '3px solid var(--primary)',
            }}
          >
            {avatarSrc ? (
              <img src={avatarSrc} alt={desarrollador.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              getInitials(desarrollador.nombre)
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <h1 style={{ margin: 0, fontSize: '1.9rem' }}>{desarrollador.nombre}</h1>
              {desarrollador.plan_suscripcion === 'PREMIUM' && (
                <span className="grade-a-badge">
                  <FontAwesomeIcon icon={faCrown} /> Desarrollador Pro
                </span>
              )}
            </div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: '580px' }}>
              {desarrollador.descripcion || 'Desarrollador de soluciones de software en NexusApp U.A.G.R.M.'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)' }}>
              {metricas.total_apps}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Apps Activas</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: '#f59e0b' }}>
              {metricas.apps_grado_a}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Sello Grado A</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--success)' }}>
              {metricas.promedio_resenas > 0 ? `${metricas.promedio_resenas.toFixed(1)} ★` : 'Nuevo'}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Reputación</div>
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: '1.5rem', marginBottom: '20px' }}>
        Portafolio Publicado ({aplicaciones.length})
      </h2>

      {aplicaciones.length === 0 ? (
        <div className="info-page-card" style={{ textAlign: 'center', padding: '48px' }}>
          <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '2.5rem', color: 'var(--text-secondary)', marginBottom: '12px' }} />
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
            Este desarrollador aún no tiene aplicaciones activas publicadas.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
          {aplicaciones.map(app => {
            const cover = getCoverUrl(app);
            return (
              <Link key={app.id} to={`/app/${app.id}`} className="market-card" style={{ color: 'var(--text-primary)' }}>
                <div style={{ position: 'relative', aspectRatio: '16 / 9', background: 'var(--surface-hover)', overflow: 'hidden' }}>
                  {cover ? (
                    <img src={cover} alt={app.titulo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
                      <FontAwesomeIcon icon={faCode} style={{ fontSize: '2rem', opacity: 0.4 }} />
                    </div>
                  )}
                  {app.sello_calidad && (
                    <span className="grade-a-badge" style={{ position: 'absolute', top: '12px', right: '12px' }}>
                      <FontAwesomeIcon icon={faAward} /> Grado A
                    </span>
                  )}
                </div>

                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', flex: 1, gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{app.titulo}</h3>
                    <span className="font-mono" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      <FontAwesomeIcon icon={faStar} style={{ color: '#f59e0b', marginRight: '4px' }} />
                      {app.promedio_resenas > 0 ? app.promedio_resenas.toFixed(1) : 'Nuevo'}
                    </span>
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem', flex: 1 }}>
                    {app.descripcion}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
                    <span className="font-mono" style={{ fontWeight: 700, color: 'var(--success)' }}>
                      Bs. {app.precio_venta.toFixed(2)}
                    </span>
                    <span style={{ fontSize: '0.84rem', color: 'var(--primary)', fontWeight: 600 }}>
                      Ver detalles <FontAwesomeIcon icon={faArrowRight} />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DeveloperProfile;
