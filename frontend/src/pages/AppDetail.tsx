import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faMicrochip,
  faCheckCircle,
  faShoppingCart,
  faCalendarAlt,
  faBookOpen,
  faCodeBranch,
  faSpinner,
  faBoxOpen,
  faUser,
  faChevronLeft,
  faChevronRight,
  faLock,
  faSignInAlt,
  faStar,
  faComment,
  faTimes,
  faShieldHalved,
  faExclamationTriangle,
  faFlag,
  faStarHalfAlt,
  faExternalLinkAlt,
  faFolderOpen,
  faFileCode,
  faHistory,
  faExclamationCircle,
  faFingerprint,
  faPaperPlane,
  faCubes,
  faRocket,
  faPlay,
  faExpand
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_URL, apiFetch, resolveMediaUrl } from '../config/api';
import AIChatbot from '../components/AIChatbot';
import ConfirmModal from '../components/ConfirmModal';
import LoadingState from '../components/LoadingState';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface AppImageItem {
  id: number;
  url: string;
  orden: number;
  es_principal: boolean;
}

interface AppDetailData {
  id: number;
  titulo: string;
  descripcion: string;
  precio_venta: number;
  tecnologia: string | null;
  url_manual: string | null;
  demo_url?: string | null;
  imagenes?: AppImageItem[];
  imagenes_urls: string | null;
  fecha_publicacion: string;
  vendedor_id: number;
  estado: string;
  manual_markdown: string | null;
  sello_calidad: boolean;
  promedio_resenas?: number;
}

interface Vendedor {
  nombre: string;
  descripcion: string | null;
}

interface ReviewItem {
  id: number;
  estrellas: number;
  comentario: string;
  fecha: string;
  autor_nombre?: string | null;
  compra_verificada?: boolean;
}

interface ArchiveFileItem {
  ruta: string;
  tamano_bytes: number;
  extension: string;
}

interface ArchiveStructure {
  total_archivos: number;
  tamano_total_bytes: number;
  extensiones: Record<string, number>;
  archivos: ArchiveFileItem[];
}

interface AppVersionItem {
  id: number;
  numero_version: string;
  notas_cambio: string | null;
  checksum_sha256: string;
  tamano_bytes: number;
  es_actual: boolean;
  fecha_creacion: string;
}

interface QualityAuditInfo {
  id: number;
  puntaje_total: number;
  complejidad_promedio: number;
  total_archivos: number;
  total_funciones: number;
  tiene_readme: boolean;
  tiene_tests: boolean;
  tiene_dependencias: boolean;
  hallazgos_seguridad: string[];
  informe_llm?: string | null;
  aprobado_grado_a: boolean;
  fecha_auditoria: string;
}

interface SbomDependencyItem {
  nombre: string;
  version: string;
  ecosistema: string;
}

interface TrlInfo {
  nivel: number;
  etiqueta: string;
  descripcion: string;
}

interface AppStructurePayload {
  estructura: ArchiveStructure | null;
  versiones: AppVersionItem[];
  ultima_auditoria: QualityAuditInfo | null;
  sbom?: SbomDependencyItem[];
  trl?: TrlInfo | null;
  sandbox_disponible?: boolean;
  sandbox_url?: string | null;
}

type ArchitectureTab = 'sandbox' | 'structure' | 'audit' | 'versions';

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const parseGalleryImages = (
  imagenes: AppImageItem[] | undefined,
  imagenesUrls: string | null,
  fallbackUrl: string | null
): string[] => {
  if (imagenes && imagenes.length > 0) {
    return [...imagenes]
      .sort((a, b) => Number(b.es_principal) - Number(a.es_principal) || a.orden - b.orden)
      .map(item => resolveMediaUrl(item.url.trim()))
      .filter(Boolean);
  }
  if (imagenesUrls) {
    return imagenesUrls
      .split(',')
      .map(item => resolveMediaUrl(item.trim()))
      .filter(Boolean);
  }
  if (fallbackUrl) {
    const resolved = resolveMediaUrl(fallbackUrl);
    return resolved ? [resolved] : [];
  }
  return [];
};

const parseTechnologies = (tecnologia?: string | null): string[] =>
  (tecnologia || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

const trackBuyerAction = (userId: number, appId: number, actionType: string): void => {
  apiFetch(`${API_URL}/ai/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario_id: userId, app_id: appId, tipo_accion: actionType })
  }).catch(() => {});
};

const AppDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  const userId = user?.id;
  const userRole = user?.rol;
  const [app, setApp] = useState<AppDetailData | null>(null);
  const [vendedor, setVendedor] = useState<Vendedor | null>(null);
  const [loadedId, setLoadedId] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [structureData, setStructureData] = useState<AppStructurePayload | null>(null);
  const [activeArchTabState, setActiveArchTabState] = useState<{ appId?: string; tab: ArchitectureTab }>({
    appId: id,
    tab: 'structure'
  });
  const [loadingPurchase, setLoadingPurchase] = useState(false);
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryBudget, setInquiryBudget] = useState('');
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [sandboxExpanded, setSandboxExpanded] = useState(false);

  const [activeImageState, setActiveImageState] = useState<{ appId?: string; index: number }>({
    appId: id,
    index: 0
  });
  const [imagesList, setImagesList] = useState<string[]>([]);

  const [showDocModal, setShowDocModal] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportMotivo, setReportMotivo] = useState('Contenido inapropiado');
  const [reportDescripcion, setReportDescripcion] = useState('');
  const [reporting, setReporting] = useState(false);

  const loading = loadedId !== id;
  const showCanceledBanner = searchParams.get('canceled') === 'true';
  const activeImage = activeImageState.appId === id ? activeImageState.index : 0;
  const activeArchTab = activeArchTabState.appId === id ? activeArchTabState.tab : 'structure';

  const handleDismissCanceledBanner = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('canceled');
    setSearchParams(nextParams, { replace: true });
  };

  useEffect(() => {
    let isCancelled = false;

    const fetchData = async () => {
      try {
        const url = userId ? `${API_URL}/apps/${id}?usuario_id=${userId}` : `${API_URL}/apps/${id}`;
        const [resApp, resStructure] = await Promise.all([
          apiFetch(url),
          apiFetch(`${API_URL}/apps/${id}/structure`)
        ]);
        if (!resApp.ok) throw new Error('Aplicación no encontrada');

        const dataApp: AppDetailData = await resApp.json();
        if (isCancelled) return;

        setError('');
        setApp(dataApp);
        setImagesList(parseGalleryImages(dataApp.imagenes, dataApp.imagenes_urls, dataApp.url_manual));

        if (resStructure.ok) {
          const parsedStructure: AppStructurePayload = await resStructure.json();
          if (!isCancelled) {
            setStructureData(parsedStructure);
          }
        } else {
          setStructureData(null);
        }

        const [resVend, resReviews] = await Promise.all([
          fetch(`${API_URL}/auth/profile/${dataApp.vendedor_id}`),
          fetch(`${API_URL}/reviews/${dataApp.id}`)
        ]);

        if (!isCancelled) {
          if (resVend.ok) {
            setVendedor(await resVend.json());
          } else {
            setVendedor(null);
          }
        }

        if (!isCancelled) {
          if (resReviews.ok) {
            const reviewsData = await resReviews.json();
            setReviews(Array.isArray(reviewsData) ? reviewsData : []);
          } else {
            setReviews([]);
          }
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          setApp(null);
          setImagesList([]);
          setVendedor(null);
          setReviews([]);
          setStructureData(null);
          setError(err instanceof Error ? err.message : 'Error al cargar la aplicación');
        }
      } finally {
        if (!isCancelled) {
          setLoadedId(id);
        }
      }
    };

    void fetchData();

    if (userId && userRole === 'COMPRADOR' && id) {
      const numericId = parseInt(id, 10);
      if (!Number.isNaN(numericId)) {
        trackBuyerAction(userId, numericId, 'visita');
      }
    }

    return () => {
      isCancelled = true;
    };
  }, [id, userId, userRole]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app || !user) return;
    setSubmittingInquiry(true);
    try {
      const res = await apiFetch(`${API_URL}/apps/${app.id}/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensaje: inquiryMessage.trim(),
          presupuesto_estimado: inquiryBudget.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string; message?: string };
      if (res.ok) {
        showToast(data.message || 'Solicitud enviada al desarrollador.', 'success');
        setShowInquiryModal(false);
        setInquiryMessage('');
        setInquiryBudget('');
      } else {
        showToast(data.detail || 'No se pudo enviar la solicitud.', 'error');
      }
    } catch {
      showToast('Error de conexión al enviar la solicitud.', 'error');
    } finally {
      setSubmittingInquiry(false);
    }
  };

  if (loading) {
    return <LoadingState variant="detail" message="Cargando detalles de la aplicación..." />;
  }

  if (error || !app) {
    return (
      <div className="container" style={{ padding: '40px 24px', flex: 1, textAlign: 'center' }}>
        <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '64px', color: 'var(--border-color)', marginBottom: '24px' }} />
        <h2>Aplicación no encontrada</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>La aplicación que buscas no existe o fue eliminada.</p>
        <Link to="/marketplace" className="btn btn-primary">Volver al Marketplace</Link>
      </div>
    );
  }

  const technologies = parseTechnologies(app.tecnologia);
  const hasReviews = Boolean(app.promedio_resenas && app.promedio_resenas > 0);
  const ratingText = hasReviews ? (app.promedio_resenas as number).toFixed(1) : 'Sin reseñas';

  const handleNextImage = () => {
    if (imagesList.length > 0) {
      setActiveImageState({ appId: id, index: (activeImage + 1) % imagesList.length });
    }
  };

  const handlePrevImage = () => {
    if (imagesList.length > 0) {
      setActiveImageState({ appId: id, index: (activeImage - 1 + imagesList.length) % imagesList.length });
    }
  };

  const handleOpenDocumentation = () => {
    setShowDocModal(true);
    if (user && user.rol === 'COMPRADOR') {
      trackBuyerAction(user.id, app.id, 'ver_doc');
    }
  };

  const handlePurchaseClick = async () => {
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }

    setLoadingPurchase(true);
    try {
      const res = await apiFetch(`${API_URL}/stripe/create-checkout-session?app_id=${app.id}&comprador_id=${user.id}`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok && data.checkout_url) {
        window.location.href = data.checkout_url;
      } else {
        showToast(data.detail || 'Error al iniciar pago.', 'error');
      }
    } catch {
      showToast('Error de conexión al procesar el pago.', 'error');
    } finally {
      setLoadingPurchase(false);
    }
  };

  const handleReport = async () => {
    if (!user) return;
    setReporting(true);
    try {
      const res = await apiFetch(`${API_URL}/apps/${app.id}/reportar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario_id: user.id,
          motivo: reportMotivo,
          descripcion: reportDescripcion
        })
      });
      if (res.ok) {
        showToast('Reporte enviado exitosamente. Revisaremos el caso a la brevedad.', 'success');
        setShowReportModal(false);
        setReportDescripcion('');
      } else {
        const data = await res.json();
        showToast(data.detail || 'Error al enviar reporte.', 'error');
      }
    } catch {
      showToast('Error de conexión al enviar el reporte.', 'error');
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1, maxWidth: '1200px', margin: '0 auto' }}>
      <Link
        to="/marketplace"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          color: 'var(--text-secondary)',
          marginBottom: '32px',
          textDecoration: 'none',
          fontWeight: 500,
          transition: 'color 0.2s'
        }}
        onMouseEnter={e => { e.currentTarget.style.color = 'var(--primary)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
      >
        <FontAwesomeIcon icon={faArrowLeft} /> Volver al Marketplace
      </Link>

      {showCanceledBanner && (
        <div
          className="animate-fade-in"
          style={{
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            color: '#fbbf24'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.95rem', fontWeight: 500 }}>
            <FontAwesomeIcon icon={faExclamationTriangle} />
            <span>El pago fue cancelado. Puedes intentarlo nuevamente cuando desees.</span>
          </div>
          <button
            type="button"
            onClick={handleDismissCanceledBanner}
            aria-label="Cerrar aviso"
            style={{
              background: 'none',
              border: 'none',
              color: '#fbbf24',
              cursor: 'pointer',
              fontSize: '1.1rem',
              padding: '4px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <FontAwesomeIcon icon={faTimes} />
          </button>
        </div>
      )}

      <div style={{ marginBottom: '48px' }}>
        <h1
          className="text-gradient"
          style={{
            fontSize: 'clamp(2.4rem, 5vw, 3.6rem)',
            fontWeight: 800,
            marginBottom: '20px',
            lineHeight: 1.12,
            letterSpacing: '-1px',
            display: 'inline-block',
          }}
        >
          {app.titulo}
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap', marginBottom: '28px' }}>
          {app.estado === 'ACTIVA' && (
            <div style={{
              background: 'rgba(59, 130, 246, 0.1)',
              color: '#60a5fa',
              padding: '6px 14px',
              borderRadius: '30px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.9rem',
              fontWeight: 600,
              border: '1px solid rgba(59,130,246,0.2)'
            }}>
              <FontAwesomeIcon icon={faCheckCircle} /> Activa
            </div>
          )}
          {app.sello_calidad && (
            <div style={{
              background: 'linear-gradient(135deg, #059669, #10b981)',
              padding: '6px 14px',
              borderRadius: '30px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.9rem',
              fontWeight: 700,
              color: 'white',
              boxShadow: '0 4px 12px rgba(16,185,129,0.3)'
            }}>
              <FontAwesomeIcon icon={faShieldHalved} /> Código Verificado
            </div>
          )}

          <div style={{ width: '1px', height: '24px', background: 'var(--border-color)', margin: '0 4px' }}></div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--primary), #8b5cf6)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.9rem',
              boxShadow: '0 2px 8px rgba(139,92,246,0.4)'
            }}>
              <FontAwesomeIcon icon={faUser} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', lineHeight: 1 }}>Desarrollador</span>
              <Link
                to={`/developer/${app.vendedor_id}`}
                style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '1rem', lineHeight: 1.2, textDecoration: 'underline', textUnderlineOffset: '3px' }}
              >
                {vendedor?.nombre || 'Cargando...'}
              </Link>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '0.95rem', marginLeft: '8px' }}>
            <FontAwesomeIcon icon={faCalendarAlt} /> <span>{new Date(app.fecha_publicacion).toLocaleDateString()}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '0.95rem', marginLeft: '8px' }}>
            <FontAwesomeIcon icon={faStar} style={{ color: hasReviews ? '#fbbf24' : 'var(--text-secondary)' }} />
            <span className="font-mono" style={{ color: hasReviews ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: 700 }}>{ratingText}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          {technologies.map((tech, idx) => (
            <span
              key={`${tech}-${idx}`}
              style={{
                background: 'var(--surface-hover)',
                color: 'var(--text-primary)',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '0.9rem',
                fontWeight: 600,
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <FontAwesomeIcon icon={faMicrochip} style={{ color: 'var(--primary)' }} />
              {tech}
            </span>
          ))}
        </div>
      </div>

      <div className="app-detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {imagesList.length > 0 && (
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ position: 'relative', width: '100%', height: '450px', borderRadius: '12px', overflow: 'hidden', background: '#000' }}>
                <img
                  src={imagesList[activeImage]}
                  alt={`${app.titulo} screenshot ${activeImage + 1}`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />

                {imagesList.length > 1 && (
                  <>
                    <button
                      onClick={handlePrevImage}
                      style={{
                        position: 'absolute',
                        left: '16px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'rgba(0,0,0,0.6)',
                        color: 'white',
                        border: '1px solid rgba(255,255,255,0.1)',
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.2s',
                        backdropFilter: 'blur(4px)'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.9)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.6)'; }}
                    >
                      <FontAwesomeIcon icon={faChevronLeft} />
                    </button>
                    <button
                      onClick={handleNextImage}
                      style={{
                        position: 'absolute',
                        right: '16px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'rgba(0,0,0,0.6)',
                        color: 'white',
                        border: '1px solid rgba(255,255,255,0.1)',
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.2s',
                        backdropFilter: 'blur(4px)'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.9)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.6)'; }}
                    >
                      <FontAwesomeIcon icon={faChevronRight} />
                    </button>
                  </>
                )}
              </div>

              {imagesList.length > 1 && (
                <div style={{ display: 'flex', gap: '12px', marginTop: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
                  {imagesList.map((img, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveImageState({ appId: id, index: idx })}
                      style={{
                        width: '80px',
                        height: '60px',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        flexShrink: 0,
                        border: activeImage === idx ? '2px solid var(--primary)' : '2px solid transparent',
                        opacity: activeImage === idx ? 1 : 0.5,
                        transition: 'all 0.2s',
                        boxShadow: activeImage === idx ? '0 0 0 2px rgba(59,130,246,0.3)' : 'none'
                      }}
                    >
                      <img src={img} alt={`thumb ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="glass-card">
            <h3 style={{ marginBottom: '20px', fontSize: '1.5rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FontAwesomeIcon icon={faBoxOpen} color="var(--primary)" /> Acerca de esta aplicación
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', lineHeight: '1.8', whiteSpace: 'pre-line', margin: 0 }}>
              {app.descripcion}
            </p>
          </div>

          {app.manual_markdown && (
            <div className="glass-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
                <div>
                  <h3 style={{ margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.4rem' }}>
                    <FontAwesomeIcon icon={faBookOpen} color="var(--primary)" /> Documentación Técnica
                  </h3>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.5, maxWidth: '400px' }}>
                    El desarrollador ha adjuntado un manual detallado con instrucciones de instalación, uso y arquitectura.
                  </p>
                </div>
                <button
                  onClick={handleOpenDocumentation}
                  className="btn btn-primary"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '14px 28px',
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    boxShadow: '0 4px 15px rgba(59,130,246,0.4)'
                  }}
                >
                  <FontAwesomeIcon icon={faBookOpen} /> Leer Documentación
                </button>
              </div>
            </div>
          )}

          <div id="app-sandbox-section" className="glass-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faFolderOpen} color="var(--primary)" /> Arquitectura, Calidad y Pruebas
              </h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {([
                  ...(structureData?.sandbox_disponible || app.demo_url
                    ? [{ key: 'sandbox' as const, label: 'Probar en Vivo', icon: faPlay }]
                    : []),
                  { key: 'structure' as const, label: 'Estructura del ZIP', icon: faFileCode },
                  { key: 'audit' as const, label: 'Auditoría Grado A', icon: faShieldHalved },
                  { key: 'versions' as const, label: 'Historial de Versiones', icon: faHistory }
                ]).map(tab => {
                  const isActive = activeArchTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveArchTabState({ appId: id, tab: tab.key })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        background: isActive ? 'var(--primary)' : 'var(--surface-hover)',
                        color: isActive ? '#ffffff' : 'var(--text-secondary)',
                        border: `1px solid ${isActive ? 'var(--primary)' : 'var(--border-color)'}`
                      }}
                    >
                      <FontAwesomeIcon icon={tab.icon} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeArchTab === 'sandbox' && (
              <div>
                {structureData?.sandbox_disponible || app.demo_url ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: 'var(--bg-color)',
                        border: '1px solid var(--border-color)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--success)', fontWeight: 600 }}>
                        <FontAwesomeIcon icon={faShieldHalved} />
                        {structureData?.sandbox_disponible
                          ? 'Sandbox Web aislado desde el ZIP (sin acceso a tu sesión)'
                          : 'Demo interactiva externa embebida'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSandboxExpanded(prev => !prev)}
                        className="btn btn-outline btn-sm"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      >
                        <FontAwesomeIcon icon={faExpand} />
                        {sandboxExpanded ? 'Tamaño normal' : 'Ampliar vista'}
                      </button>
                    </div>

                    <div
                      style={{
                        borderRadius: '12px',
                        overflow: 'hidden',
                        border: '1px solid var(--border-color)',
                        background: '#ffffff',
                      }}
                    >
                      <iframe
                        title={`Prueba interactiva de ${app.titulo}`}
                        src={
                          structureData?.sandbox_disponible && structureData.sandbox_url
                            ? resolveMediaUrl(structureData.sandbox_url)
                            : (app.demo_url ?? '')
                        }
                        sandbox={
                          structureData?.sandbox_disponible
                            ? 'allow-scripts allow-forms'
                            : 'allow-scripts allow-forms allow-same-origin allow-popups'
                        }
                        style={{
                          width: '100%',
                          height: sandboxExpanded ? '720px' : '540px',
                          border: 'none',
                          display: 'block',
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 16px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px dashed var(--border-color)', color: 'var(--text-secondary)' }}>
                    Esta aplicación no incluye una interfaz web ejecutable en sandbox.
                  </div>
                )}
              </div>
            )}

            {activeArchTab === 'structure' && (
              <div>
                {structureData && structureData.estructura && structureData.estructura.total_archivos > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                      <span style={{ background: 'rgba(59,130,246,0.12)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.25)', borderRadius: '8px', padding: '6px 12px', fontSize: '0.85rem', fontWeight: 600 }}>
                        {structureData.estructura.total_archivos} archivos
                      </span>
                      <span style={{ background: 'rgba(139,92,246,0.12)', color: 'var(--accent)', border: '1px solid rgba(139,92,246,0.25)', borderRadius: '8px', padding: '6px 12px', fontSize: '0.85rem', fontWeight: 600 }}>
                        Tamaño total: {formatFileSize(structureData.estructura.tamano_total_bytes)}
                      </span>
                      {structureData.trl && (
                        <span
                          title={structureData.trl.descripcion}
                          style={{
                            background: 'rgba(16,185,129,0.14)',
                            color: 'var(--success)',
                            border: '1px solid rgba(16,185,129,0.3)',
                            borderRadius: '8px',
                            padding: '6px 12px',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <FontAwesomeIcon icon={faRocket} />
                          {structureData.trl.etiqueta}
                        </span>
                      )}
                    </div>

                    {structureData.sbom && structureData.sbom.length > 0 && (
                      <div style={{ background: 'var(--bg-color)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          <FontAwesomeIcon icon={faCubes} style={{ color: 'var(--primary)' }} />
                          SBOM — Dependencias Detectadas ({structureData.sbom.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {structureData.sbom.slice(0, 18).map(dep => (
                            <span key={`${dep.ecosistema}-${dep.nombre}`} className="tech-pill">
                              {dep.nombre} {dep.version !== '*' ? dep.version : ''} ({dep.ecosistema})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {Object.keys(structureData.estructura.extensiones).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {Object.entries(structureData.estructura.extensiones)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 12)
                          .map(([ext, count]) => (
                            <span
                              key={ext}
                              style={{
                                background: 'var(--surface-hover)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '999px',
                                padding: '4px 10px',
                                fontSize: '0.78rem',
                                color: 'var(--text-secondary)',
                                fontFamily: 'monospace'
                              }}
                            >
                              {ext}: {count}
                            </span>
                          ))}
                      </div>
                    )}

                    <div
                      style={{
                        maxHeight: '280px',
                        overflowY: 'auto',
                        background: 'rgba(0,0,0,0.28)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        padding: '12px 14px'
                      }}
                    >
                      {structureData.estructura.archivos.map(fileItem => (
                        <div
                          key={fileItem.ruta}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '6px 4px',
                            borderBottom: '1px solid rgba(255,255,255,0.05)',
                            fontFamily: 'monospace',
                            fontSize: '0.84rem'
                          }}
                        >
                          <span style={{ color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <FontAwesomeIcon icon={faFileCode} style={{ color: 'var(--primary)', marginRight: '8px', fontSize: '0.78rem' }} />
                            {fileItem.ruta}
                          </span>
                          <span style={{ color: 'var(--text-secondary)', flexShrink: 0, fontSize: '0.78rem' }}>
                            {formatFileSize(fileItem.tamano_bytes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 16px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px dashed var(--border-color)', color: 'var(--text-secondary)' }}>
                    No hay un archivo ZIP adjunto o no se pudo inspeccionar su estructura.
                  </div>
                )}
              </div>
            )}

            {activeArchTab === 'audit' && (
              <div>
                {structureData && structureData.ultima_auditoria ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span
                          style={{
                            padding: '6px 14px',
                            borderRadius: '999px',
                            fontWeight: 700,
                            fontSize: '1rem',
                            background: structureData.ultima_auditoria.aprobado_grado_a ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)',
                            color: structureData.ultima_auditoria.aprobado_grado_a ? 'var(--success)' : '#f59e0b',
                            border: `1px solid ${structureData.ultima_auditoria.aprobado_grado_a ? 'rgba(16,185,129,0.35)' : 'rgba(245,158,11,0.35)'}`
                          }}
                        >
                          <FontAwesomeIcon icon={faShieldHalved} style={{ marginRight: '8px' }} />
                          {structureData.ultima_auditoria.puntaje_total} / 100
                        </span>
                        <span style={{ fontWeight: 600, fontSize: '0.92rem', color: structureData.ultima_auditoria.aprobado_grado_a ? 'var(--success)' : '#f59e0b' }}>
                          {structureData.ultima_auditoria.aprobado_grado_a ? 'Sello Grado A Aprobado' : 'Sin Sello Grado A'}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Auditado el {new Date(structureData.ultima_auditoria.fecha_auditoria).toLocaleDateString('es-BO')}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
                      <div style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px' }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Complejidad Promedio</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{structureData.ultima_auditoria.complejidad_promedio.toFixed(2)}</div>
                      </div>
                      <div style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px' }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Archivos Analizados</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{structureData.ultima_auditoria.total_archivos}</div>
                      </div>
                      <div style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px' }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Funciones</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{structureData.ultima_auditoria.total_funciones}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {[
                        { label: 'README', ok: structureData.ultima_auditoria.tiene_readme },
                        { label: 'Tests', ok: structureData.ultima_auditoria.tiene_tests },
                        { label: 'Dependencias', ok: structureData.ultima_auditoria.tiene_dependencias }
                      ].map(item => (
                        <span
                          key={item.label}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '5px 12px',
                            borderRadius: '999px',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            background: item.ok ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.12)',
                            color: item.ok ? 'var(--success)' : '#f87171',
                            border: `1px solid ${item.ok ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.28)'}`
                          }}
                        >
                          <FontAwesomeIcon icon={item.ok ? faCheckCircle : faExclamationCircle} />
                          {item.label}
                        </span>
                      ))}
                    </div>

                    {structureData.ultima_auditoria.hallazgos_seguridad.length > 0 && (
                      <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '10px', padding: '14px' }}>
                        <div style={{ color: '#f87171', fontWeight: 700, fontSize: '0.88rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <FontAwesomeIcon icon={faExclamationTriangle} />
                          Hallazgos de Seguridad ({structureData.ultima_auditoria.hallazgos_seguridad.length})
                        </div>
                        <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-primary)', fontSize: '0.86rem', lineHeight: 1.55 }}>
                          {structureData.ultima_auditoria.hallazgos_seguridad.map((finding, idx) => (
                            <li key={`${finding}-${idx}`}>{finding}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {structureData.ultima_auditoria.informe_llm && (
                      <div style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '14px' }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)', marginBottom: '6px' }}>
                          Informe Técnico de Auditoría
                        </div>
                        <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                          {structureData.ultima_auditoria.informe_llm}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 16px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px dashed var(--border-color)', color: 'var(--text-secondary)' }}>
                    Esta aplicación aún no cuenta con una auditoría de calidad registrada.
                  </div>
                )}
              </div>
            )}

            {activeArchTab === 'versions' && (
              <div>
                {structureData && structureData.versiones.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {structureData.versiones.map(version => (
                      <div
                        key={version.id}
                        style={{
                          padding: '16px',
                          background: 'var(--surface-hover)',
                          borderRadius: '10px',
                          border: `1px solid ${version.es_actual ? 'rgba(59,130,246,0.4)' : 'var(--border-color)'}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                              v{version.numero_version}
                            </span>
                            {version.es_actual && (
                              <span
                                style={{
                                  padding: '3px 10px',
                                  borderRadius: '999px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  background: 'rgba(16,185,129,0.16)',
                                  color: 'var(--success)',
                                  border: '1px solid rgba(16,185,129,0.35)'
                                }}
                              >
                                Actual
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            {new Date(version.fecha_creacion).toLocaleDateString('es-BO')}
                          </span>
                        </div>

                        {version.notas_cambio && (
                          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            {version.notas_cambio}
                          </p>
                        )}

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                          <span>Tamaño: {formatFileSize(version.tamano_bytes)}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <FontAwesomeIcon icon={faFingerprint} style={{ color: 'var(--primary)' }} />
                            SHA-256: {version.checksum_sha256.slice(0, 12)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 16px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px dashed var(--border-color)', color: 'var(--text-secondary)' }}>
                    No hay historial de versiones disponible para esta aplicación.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="glass-card">
            <h3 style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.4rem' }}>
              <FontAwesomeIcon icon={faComment} color="var(--primary)" /> Reseñas de Compradores
            </h3>
            {reviews.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px dashed var(--border-color)' }}>
                <FontAwesomeIcon icon={faStar} style={{ fontSize: '2rem', color: 'var(--text-secondary)', marginBottom: '16px', opacity: 0.5 }} />
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', margin: 0 }}>Aún no hay reseñas para esta aplicación.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {reviews.map(review => (
                  <div key={review.id} style={{ padding: '20px', background: 'var(--surface-hover)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#fbbf24' }}>
                          {[1, 2, 3, 4, 5].map(star => (
                            <FontAwesomeIcon
                              key={star}
                              icon={star <= review.estrellas ? faStar : (star - 0.5 === review.estrellas ? faStarHalfAlt : faStar)}
                              style={{ opacity: star <= Math.ceil(review.estrellas) ? 1 : 0.3 }}
                            />
                          ))}
                        </div>
                        {review.autor_nombre && (
                          <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                            {review.autor_nombre}
                          </span>
                        )}
                        {review.compra_verificada && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '2px 9px',
                              borderRadius: '999px',
                              background: 'rgba(16,185,129,0.14)',
                              color: 'var(--success)',
                              border: '1px solid rgba(16,185,129,0.3)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                            }}
                          >
                            <FontAwesomeIcon icon={faCheckCircle} /> Compra Verificada
                          </span>
                        )}
                      </div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                        {new Date(review.fecha).toLocaleDateString('es-BO')}
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-primary)', margin: 0, fontSize: '1.05rem', lineHeight: 1.6 }}>{review.comentario}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ position: 'sticky', top: '100px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-card" style={{ padding: '32px 24px', border: '1px solid rgba(59,130,246,0.3)', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' }}>
            <h3 style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 500 }}>Licencia Completa</h3>
            <div style={{ fontSize: '3.5rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', marginBottom: '24px', lineHeight: 1, letterSpacing: '-1px' }}>
              Bs. {app.precio_venta.toFixed(2)}
            </div>

            {(structureData?.sandbox_disponible || app.demo_url) && (
              <button
                type="button"
                onClick={() => {
                  setActiveArchTabState({ appId: id, tab: 'sandbox' });
                  document.getElementById('app-sandbox-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="btn btn-outline"
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  fontSize: '0.98rem',
                  fontWeight: 700,
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  borderColor: 'var(--success)',
                  color: 'var(--success)',
                }}
              >
                <FontAwesomeIcon icon={faPlay} />
                Probar App en Vivo (Sandbox)
              </button>
            )}

            {app.demo_url && (
              <a
                href={app.demo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  fontSize: '0.98rem',
                  fontWeight: 600,
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  textDecoration: 'none',
                  borderColor: 'rgba(139,92,246,0.45)',
                  color: 'var(--accent)'
                }}
              >
                <FontAwesomeIcon icon={faExternalLinkAlt} />
                Ver Demo en Vivo
              </a>
            )}

            {!user || user.rol === 'COMPRADOR' ? (
              <>
                <button
                  onClick={handlePurchaseClick}
                  disabled={loadingPurchase}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '18px',
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    marginBottom: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    boxShadow: '0 4px 20px rgba(59,130,246,0.4)',
                    transition: 'all 0.2s'
                  }}
                >
                  {loadingPurchase ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faShoppingCart} />}
                  Adquirir Código Fuente
                </button>

                {!user ? (
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      <FontAwesomeIcon icon={faLock} style={{ color: 'var(--primary)', width: '16px' }} />
                      <span>Pago 100% seguro y encriptado.</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      <FontAwesomeIcon icon={faSignInAlt} style={{ width: '16px' }} />
                      <span>Requiere cuenta para descargar.</span>
                    </div>
                  </div>
                ) : (
                  <div style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.2)', padding: '16px', borderRadius: '12px', display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <FontAwesomeIcon icon={faShieldHalved} style={{ color: '#10b981', marginTop: '4px' }} />
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
                      <strong style={{ color: '#10b981' }}>Pago seguro.</strong> Obtendrás acceso instantáneo de por vida al código fuente validado.
                    </p>
                  </div>
                )}

                {user && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowInquiryModal(true)}
                      className="btn btn-outline"
                      style={{
                        width: '100%',
                        marginTop: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        color: 'var(--primary)',
                        borderColor: 'rgba(59,130,246,0.35)',
                        fontSize: '0.9rem'
                      }}
                    >
                      <FontAwesomeIcon icon={faPaperPlane} /> Solicitar Personalización
                    </button>
                    <button
                      onClick={() => setShowReportModal(true)}
                      className="btn btn-outline"
                      style={{
                        width: '100%',
                        marginTop: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        color: '#ef4444',
                        borderColor: 'rgba(239,68,68,0.3)',
                        fontSize: '0.9rem'
                      }}
                    >
                      <FontAwesomeIcon icon={faFlag} /> Reportar Aplicación
                    </button>
                  </>
                )}
              </>
            ) : user.rol === 'ADMIN' ? (
              <div style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.3)', padding: '16px', borderRadius: '12px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <FontAwesomeIcon icon={faShieldHalved} style={{ color: '#60a5fa', marginTop: '4px' }} />
                <p style={{ color: '#93c5fd', fontSize: '0.95rem', margin: 0, lineHeight: 1.5 }}>
                  <strong>Sesión de Administrador</strong>. Estás visualizando esta aplicación con permisos administrativos.
                </p>
              </div>
            ) : (
              <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '16px', borderRadius: '12px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <FontAwesomeIcon icon={faUser} style={{ color: '#f59e0b', marginTop: '4px' }} />
                <p style={{ color: '#f59e0b', fontSize: '0.95rem', margin: 0, lineHeight: 1.5 }}>
                  Tu cuenta es de <strong>Vendedor</strong>. Para realizar compras en el marketplace, necesitas utilizar una cuenta de Comprador.
                </p>
              </div>
            )}
          </div>

          <div className="glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <FontAwesomeIcon icon={faCodeBranch} style={{ color: 'var(--primary)', fontSize: '1.2rem', marginTop: '2px' }} />
              <div>
                <h4 style={{ margin: '0 0 4px 0', fontSize: '1rem', color: 'var(--text-primary)' }}>Código Garantizado</h4>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Revisamos que el código compile y se entregue tal como se describe.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AIChatbot appId={app.id} />

      {showInquiryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Solicitar personalización al desarrollador"
          onClick={() => setShowInquiryModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 2100,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="glass-card"
            style={{ width: 'min(520px, 100%)', padding: '28px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faPaperPlane} style={{ color: 'var(--primary)' }} />
                Solicitar Personalización
              </h3>
              <button type="button" onClick={() => setShowInquiryModal(false)} aria-label="Cerrar solicitud" style={{ color: 'var(--text-secondary)' }}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '18px' }}>
              Envía tu requerimiento a <strong>{vendedor?.nombre || 'el desarrollador'}</strong> para adaptar{' '}
              <strong>{app.titulo}</strong> a tu empresa.
            </p>
            <form onSubmit={handleInquirySubmit}>
              <div className="form-group">
                <label className="form-label">¿Qué adaptación necesitas?</label>
                <textarea
                  className="form-control"
                  required
                  minLength={10}
                  rows={4}
                  value={inquiryMessage}
                  onChange={e => setInquiryMessage(e.target.value)}
                  placeholder="Ej: Necesitamos soporte para 3 sucursales y facturación local..."
                />
              </div>
              <div className="form-group">
                <label className="form-label">Presupuesto estimado (opcional)</label>
                <input
                  type="text"
                  className="form-control"
                  value={inquiryBudget}
                  onChange={e => setInquiryBudget(e.target.value)}
                  placeholder="Ej: Bs. 800 - Bs. 1.500"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowInquiryModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingInquiry}>
                  {submittingInquiry ? 'Enviando...' : 'Enviar Solicitud'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDocModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000,
          padding: '20px'
        }}>
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '900px', height: '90vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 30px', borderBottom: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.02)' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.4rem' }}>
                <FontAwesomeIcon icon={faBookOpen} color="var(--primary)" />
                Lector de Documentación
              </h3>
              <button
                onClick={() => setShowDocModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.5rem', transition: 'color 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.color = 'white'; }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <div style={{ padding: '30px', overflowY: 'auto', flex: 1, color: 'var(--text-primary)', fontSize: '1.05rem', lineHeight: '1.7' }} className="markdown-reader">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {app.manual_markdown || ''}
              </ReactMarkdown>
            </div>
          </div>
        </div>
      )}

      {showReportModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '480px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faExclamationTriangle} color="#ef4444" />
                Reportar Aplicación
              </h3>
              <button onClick={() => setShowReportModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.95rem' }}>
              ¿Encontraste un problema con esta aplicación? Selecciona el motivo y descríbelo para que nuestro equipo lo revise.
            </p>

            <div className="form-group">
              <label className="form-label">Motivo del reporte</label>
              <select className="form-control" value={reportMotivo} onChange={e => setReportMotivo(e.target.value)}>
                <option value="Contenido inapropiado">Contenido inapropiado</option>
                <option value="Código malicioso o virus">Código malicioso o virus</option>
                <option value="Falsa descripción / Estafa">Falsa descripción / Estafa</option>
                <option value="Derechos de autor / Plagio">Derechos de autor / Plagio</option>
                <option value="Otro">Otro</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Descripción detallada (Opcional)</label>
              <textarea
                className="form-control"
                rows={4}
                value={reportDescripcion}
                onChange={e => setReportDescripcion(e.target.value)}
                placeholder="Por favor, da más detalles sobre el problema..."
              ></textarea>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '28px' }}>
              <button onClick={() => setShowReportModal(false)} className="btn btn-outline">Cancelar</button>
              <button
                onClick={handleReport}
                className="btn btn-primary"
                disabled={reporting}
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
              >
                {reporting ? <><FontAwesomeIcon icon={faSpinner} spin /> Enviando...</> : <><FontAwesomeIcon icon={faFlag} /> Enviar Reporte</>}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={showAuthPrompt}
        title="Inicia sesión para comprar"
        message="Debes iniciar sesión o registrarte para adquirir el código fuente de esta aplicación. ¿Deseas ir al inicio de sesión ahora?"
        confirmText="Ir a Iniciar Sesión"
        cancelText="Seguir explorando"
        onConfirm={() => {
          setShowAuthPrompt(false);
          navigate('/login');
        }}
        onCancel={() => setShowAuthPrompt(false)}
      />
    </div>
  );
};

export default AppDetail;
