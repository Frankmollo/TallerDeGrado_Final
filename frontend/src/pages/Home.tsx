import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faSearch,
  faWandMagicSparkles,
  faCode,
  faMicrochip,
  faChartLine,
} from '@fortawesome/free-solid-svg-icons';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL } from '../config/api';
import './Home.css';

interface CatalogMetrics {
  appsCount: number;
  categoriesCount: number;
}

const Home: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [metrics, setMetrics] = useState<CatalogMetrics>({ appsCount: 0, categoriesCount: 0 });
  const navigate = useNavigate();

  useEffect(() => {
    let isCancelled = false;

    const loadCatalogMetrics = async () => {
      try {
        const [appsRes, catsRes] = await Promise.all([
          fetch(`${API_URL}/apps/`),
          fetch(`${API_URL}/apps/categorias`),
        ]);
        const appsData = appsRes.ok ? await appsRes.json() : [];
        const catsData = catsRes.ok ? await catsRes.json() : [];
        if (!isCancelled) {
          setMetrics({
            appsCount: Array.isArray(appsData) ? appsData.length : 0,
            categoriesCount: Array.isArray(catsData) ? catsData.length : 0,
          });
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
      <section className="hero">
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
            <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ fontSize: '24px' }} />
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

          <div className="hero-stats">
            <div className="stat">
              <span className="stat-number">{metrics.appsCount > 0 ? metrics.appsCount : '8+'}</span>
              <span className="stat-label">Apps Publicadas</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat">
              <span className="stat-number">{metrics.categoriesCount > 0 ? metrics.categoriesCount : '4+'}</span>
              <span className="stat-label">Categorías Activas</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat">
              <span className="stat-number">100%</span>
              <span className="stat-label">Auditado con AST + IA</span>
            </div>
          </div>
        </div>
      </section>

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
