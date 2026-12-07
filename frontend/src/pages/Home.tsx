import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faSearch,
  faWandMagicSparkles,
  faCode,
  faMicrochip,
  faChartLine,
  faAward,
  faStar,
  faArrowRight,
  faLayerGroup,
} from '@fortawesome/free-solid-svg-icons';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL, resolveMediaUrl } from '../config/api';
import './Home.css';

interface CatalogMetrics {
  appsCount: number;
  categoriesCount: number;
}

interface HomeCategory {
  id: number;
  nombre: string;
}

interface FeaturedApp {
  id: number;
  titulo: string;
  descripcion: string;
  tecnologia: string;
  precio_venta: number;
  sello_calidad?: boolean;
  promedio_resenas?: number;
  imagenes_urls?: string | null;
  imagenes?: { url: string; es_principal?: boolean }[];
}

const getAppCoverUrl = (app: FeaturedApp): string | null => {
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

const extractTechTags = (tecnologia?: string): string[] =>
  (tecnologia || '')
    .split(/[,/|+]+/)
    .map(tag => tag.trim())
    .filter(Boolean)
    .slice(0, 3);

const Home: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [metrics, setMetrics] = useState<CatalogMetrics>({ appsCount: 0, categoriesCount: 0 });
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [featuredApps, setFeaturedApps] = useState<FeaturedApp[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    let isCancelled = false;

    const loadCatalogMetrics = async () => {
      try {
        const [appsRes, catsRes] = await Promise.all([
          fetch(`${API_URL}/apps/`),
          fetch(`${API_URL}/apps/categorias`),
        ]);
        const appsData = appsRes.ok ? ((await appsRes.json()) as unknown) : [];
        const catsData = catsRes.ok ? ((await catsRes.json()) as unknown) : [];
        const appsList = Array.isArray(appsData) ? (appsData as FeaturedApp[]) : [];
        const catsList = Array.isArray(catsData) ? (catsData as HomeCategory[]) : [];

        const topApps = [...appsList]
          .sort((a, b) => {
            const gradeDiff = Number(Boolean(b.sello_calidad)) - Number(Boolean(a.sello_calidad));
            if (gradeDiff !== 0) return gradeDiff;
            return (b.promedio_resenas ?? 0) - (a.promedio_resenas ?? 0);
          })
          .slice(0, 3);

        if (!isCancelled) {
          setMetrics({
            appsCount: appsList.length,
            categoriesCount: catsList.length,
          });
          setCategories(catsList.slice(0, 6));
          setFeaturedApps(topApps);
        }
      } catch {
        void 0;
      }
    };

    void loadCatalogMetrics();

    return () => {
      isCancelled = true;
    };
  }, []);

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    navigate(trimmed ? `/marketplace?q=${encodeURIComponent(trimmed)}` : '/marketplace');
  };

  return (
    <div className="home-container">
      <section className="hero hero-dot-grid">
        <div className="bg-glow"></div>
        <div className="bg-glow-accent"></div>

        <div className="container hero-content animate-fade-in">
          <div className="badge glass">
            <FontAwesomeIcon icon={faWandMagicSparkles} className="text-gradient" />
            <span>Marketplace Académico Potenciado por IA</span>
          </div>

          <h1 className="hero-title">
            Transforma Código Universitario en <br />
            <span className="text-gradient">Soluciones Reales</span>
          </h1>

          <p className="hero-subtitle">
            La plataforma de la U.A.G.R.M. que conecta el talento estudiantil con PyMEs.
            Descubre software auditado con análisis estático e Inteligencia Artificial listo para tu negocio.
          </p>

          <form className="search-bar glass" onSubmit={handleSearch}>
            <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ fontSize: '20px' }} />
            <input
              type="text"
              placeholder="Describe lo que necesitas... ej. 'Sistema para gestionar mi farmacia o inventario'"
              className="search-input"
              aria-label="Buscar aplicaciones en el marketplace"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <button type="submit" className="btn btn-primary search-btn">
              Explorar
            </button>
          </form>

          {categories.length > 0 && (
            <div className="hero-category-chips" aria-label="Categorías populares">
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className="category-chip"
                  onClick={() => navigate(`/marketplace?category=${encodeURIComponent(cat.nombre)}`)}
                >
                  <FontAwesomeIcon icon={faLayerGroup} style={{ fontSize: '0.75rem' }} />
                  {cat.nombre}
                </button>
              ))}
            </div>
          )}

          <div className="hero-stats">
            <div className="stat">
              <span className="stat-number font-mono">{metrics.appsCount > 0 ? metrics.appsCount : '8+'}</span>
              <span className="stat-label">Apps Publicadas</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat">
              <span className="stat-number font-mono">{metrics.categoriesCount > 0 ? metrics.categoriesCount : '4+'}</span>
              <span className="stat-label">Categorías Activas</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat">
              <span className="stat-number font-mono">100%</span>
              <span className="stat-label">Auditado con AST + IA</span>
            </div>
          </div>
        </div>
      </section>

      {featuredApps.length > 0 && (
        <section className="featured-section container">
          <div className="featured-header">
            <div>
              <span className="section-eyebrow">Catálogo en vivo</span>
              <h2>
                Software <span className="text-gradient">Destacado</span>
              </h2>
            </div>
            <Link to="/marketplace" className="btn btn-outline">
              Ver catálogo completo
              <FontAwesomeIcon icon={faArrowRight} />
            </Link>
          </div>

          <div className="featured-grid">
            {featuredApps.map(app => {
              const cover = getAppCoverUrl(app);
              const tags = extractTechTags(app.tecnologia);
              return (
                <Link key={app.id} to={`/app/${app.id}`} className="market-card featured-app-card">
                  <div className="featured-cover">
                    {cover ? (
                      <img src={cover} alt={app.titulo} loading="lazy" />
                    ) : (
                      <div className="featured-cover-placeholder">
                        <FontAwesomeIcon icon={faCode} style={{ fontSize: '2.2rem', opacity: 0.4 }} />
                      </div>
                    )}
                    {app.sello_calidad && (
                      <span className="grade-a-badge featured-grade-badge">
                        <FontAwesomeIcon icon={faAward} />
                        Grado A
                      </span>
                    )}
                  </div>

                  <div className="featured-body">
                    <div className="featured-title-row">
                      <h3>{app.titulo}</h3>
                      <span className="featured-rating font-mono">
                        <FontAwesomeIcon icon={faStar} style={{ color: '#f59e0b' }} />
                        {(app.promedio_resenas ?? 0).toFixed(1)}
                      </span>
                    </div>
                    <p className="featured-desc">{app.descripcion}</p>

                    <div className="featured-tags">
                      {tags.map(tag => (
                        <span key={tag} className="tech-pill">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="featured-footer">
                      <span className="featured-price font-mono">
                        Bs. {Number(app.precio_venta || 0).toFixed(2)}
                      </span>
                      <span className="featured-cta">
                        Ver detalles <FontAwesomeIcon icon={faArrowRight} />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="features container" id="features">
        <div className="section-header">
          <h2>
            ¿Por qué elegir Nexus<span className="text-gradient">App</span>?
          </h2>
          <p>Cerrando la brecha entre la excelencia académica y las necesidades comerciales reales.</p>
        </div>

        <div className="features-grid">
          <div className="feature-card glass-card delay-100 animate-fade-in">
            <div className="feature-icon-wrapper">
              <FontAwesomeIcon icon={faMicrochip} className="feature-icon" style={{ fontSize: '28px' }} />
            </div>
            <h3>Búsqueda Semántica IA</h3>
            <p>
              Nuestro motor vectorial y de lenguaje natural entiende tu problema de negocio y te
              recomienda la aplicación exacta que necesitas.
            </p>
          </div>

          <div className="feature-card glass-card delay-200 animate-fade-in">
            <div className="feature-icon-wrapper">
              <FontAwesomeIcon icon={faCode} className="feature-icon" style={{ fontSize: '28px' }} />
            </div>
            <h3>Auditoría Grado A y Manuales</h3>
            <p>
              Cada proyecto puede auditarse con análisis estático real (AST), estructura verificable
              del ZIP y documentación generada automáticamente.
            </p>
          </div>

          <div className="feature-card glass-card delay-300 animate-fade-in">
            <div className="feature-icon-wrapper">
              <FontAwesomeIcon icon={faChartLine} className="feature-icon" style={{ fontSize: '28px' }} />
            </div>
            <h3>Precios Inteligentes</h3>
            <p>
              Para desarrolladores, nuestra IA analiza la arquitectura del código fuente y sugiere
              el precio óptimo de mercado para maximizar ventas.
            </p>
          </div>
        </div>
      </section>

      <section className="cta-section container">
        <div className="cta-card glass-card">
          <div className="cta-content">
            <h2>¿Listo para monetizar tu proyecto académico?</h2>
            <p>
              Únete a la comunidad universitaria que convierte sus proyectos de grado y materias en
              activos digitales rentables.
            </p>
            <div className="cta-actions">
              <Link to="/register" className="btn btn-primary">
                Empezar a Vender Hoy
              </Link>
              <Link to="/marketplace" className="btn btn-outline">
                Explorar Marketplace
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
