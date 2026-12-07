import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_URL, apiFetch, resolveMediaUrl } from '../config/api';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faSearch,
  faFilter,
  faStar,
  faMicrochip,
  faSpinner,
  faBoxOpen,
  faWandMagicSparkles,
  faMicrophone,
  faShieldHalved,
  faScaleBalanced,
  faTimes,
  faCheck
} from '@fortawesome/free-solid-svg-icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface CompareAppSummary {
  id: number;
  titulo: string;
  descripcion: string;
  tecnologia: string;
  precio_venta: number;
  sello_calidad: boolean;
  puntaje_auditoria: number | null;
  promedio_resenas: number;
  visitas: number;
}

interface CompareResult {
  app_1: CompareAppSummary;
  app_2: CompareAppSummary;
  analisis: string;
}

interface Categoria {
  id: number;
  nombre: string;
  icono: string;
}

interface AppImageItem {
  id: number;
  url: string;
  orden: number;
  es_principal: boolean;
}

interface AppItem {
  id: number;
  titulo: string;
  descripcion: string;
  precio_venta: number;
  tecnologia: string | null;
  url_manual: string | null;
  imagenes?: AppImageItem[];
  imagenes_urls?: string | null;
  sello_calidad?: boolean;
  razon_ia?: string;
  promedio_resenas?: number;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const getCoverRawUrl = (app: AppItem): string | null => {
  const structuredUrl = app.imagenes?.[0]?.url;
  if (structuredUrl) return structuredUrl;
  return app.imagenes_urls || app.url_manual || null;
};

const buildCoverBackgroundImage = (rawUrls?: string | null): string => {
  if (!rawUrls) return 'none';
  const firstUrl = rawUrls.split(',')[0]?.trim();
  const resolved = resolveMediaUrl(firstUrl);
  return resolved ? `url(${resolved})` : 'none';
};

const parseTechnologies = (tecnologia?: string | null): string[] =>
  (tecnologia || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

const resolveOrderingFromParam = (sortParam: string): string => {
  if (sortParam === 'top') return 'valoracion_desc';
  if (
    sortParam === 'fecha_desc' ||
    sortParam === 'precio_asc' ||
    sortParam === 'precio_desc' ||
    sortParam === 'valoracion_desc'
  ) {
    return sortParam;
  }
  return 'fecha_desc';
};

const Marketplace: React.FC = () => {
  const { user, updateLocalUser } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id;
  const userRole = user?.rol;
  const userConsultasIa = user?.consultas_ia ?? 0;
  const hasUser = Boolean(user);
  const [searchParams] = useSearchParams();
  const qParam = searchParams.get('q') || '';
  const sortParam = searchParams.get('sort') || '';
  const categoryParam = searchParams.get('category') || '';
  const gradoAParam = searchParams.get('grado_a') === 'true';

  const [searchDraft, setSearchDraft] = useState<{ q: string; value: string }>({
    q: qParam,
    value: qParam
  });
  const [debouncedDraft, setDebouncedDraft] = useState<{ q: string; value: string }>({
    q: qParam,
    value: qParam
  });
  const [categorySelection, setCategorySelection] = useState<{ param: string; value: string } | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loadedCatalogKey, setLoadedCatalogKey] = useState<string | null>(null);
  const [aiRequest, setAiRequest] = useState<{
    query: string;
    nonce: number;
    userId: number;
    nextConsultasIa: number | null;
  } | null>(null);
  const [loadedAiNonce, setLoadedAiNonce] = useState<number | null>(null);
  const [isAiSearch, setIsAiSearch] = useState(false);
  const defaultOrdering = resolveOrderingFromParam(sortParam);
  const [orderingDraft, setOrderingDraft] = useState<{ sort: string; value: string }>({
    sort: sortParam,
    value: defaultOrdering
  });
  const [soloGradoADraft, setSoloGradoADraft] = useState<{ param: boolean; value: boolean }>({
    param: gradoAParam,
    value: gradoAParam,
  });

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceSearchTimerRef = useRef<number | null>(null);

  const [recommendations, setRecommendations] = useState<AppItem[]>([]);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [recNonce, setRecNonce] = useState(0);
  const [loadedRecKey, setLoadedRecKey] = useState<string | null>(null);
  const [compareList, setCompareList] = useState<AppItem[]>([]);
  const [compareNeed, setCompareNeed] = useState('');
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);

  const searchTerm = searchDraft.q === qParam ? searchDraft.value : qParam;
  const debouncedSearch = debouncedDraft.q === qParam ? debouncedDraft.value : qParam;
  const ordering = orderingDraft.sort === sortParam ? orderingDraft.value : defaultOrdering;
  const soloGradoA = soloGradoADraft.param === gradoAParam ? soloGradoADraft.value : gradoAParam;

  const matchedCategoryId = (() => {
    if (!categoryParam || categorias.length === 0) return '';
    const normalized = categoryParam.trim().toLowerCase();
    const matched = categorias.find(c => c.nombre.toLowerCase().includes(normalized));
    return matched ? String(matched.id) : '';
  })();

  const categoriaId =
    categorySelection && categorySelection.param === categoryParam
      ? categorySelection.value
      : matchedCategoryId;

  const catalogQueryString = (() => {
    const params = new URLSearchParams();
    if (!isAiSearch && debouncedSearch) params.append('q', debouncedSearch);
    if (categoriaId) params.append('categoria_id', categoriaId);
    if (ordering) params.append('ordering', ordering);
    if (soloGradoA) params.append('solo_grado_a', 'true');
    if (userId) params.append('usuario_id', userId.toString());
    return params.toString();
  })();

  const showingAiResults = aiRequest !== null;
  const aiLoading = aiRequest !== null && loadedAiNonce !== aiRequest.nonce;
  const loading = aiLoading || (!showingAiResults && loadedCatalogKey !== catalogQueryString);
  const activeRecKey =
    showRecommendations && userRole === 'COMPRADOR' && userId ? `${userId}:${recNonce}` : null;
  const loadingRec = activeRecKey !== null && loadedRecKey !== activeRecKey;

  useEffect(() => {
    const speechWindow = window as WindowWithSpeechRecognition;
    const SpeechRecognitionApi = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognitionApi) {
      recognitionRef.current = null;
      return;
    }

    const recognition = new SpeechRecognitionApi();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'es-ES';

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setSearchDraft({ q: qParam, value: transcript });
      if (isAiSearch) {
        const trimmed = transcript.trim();
        if (trimmed) {
          if (voiceSearchTimerRef.current !== null) {
            window.clearTimeout(voiceSearchTimerRef.current);
          }
          voiceSearchTimerRef.current = window.setTimeout(() => {
            setAiRequest(prev => ({
              query: trimmed,
              nonce: (prev?.nonce ?? 0) + 1,
              userId: userId || 0,
              nextConsultasIa: hasUser ? userConsultasIa + 1 : null
            }));
          }, 200);
        }
      } else {
        setDebouncedDraft({ q: qParam, value: transcript });
      }
    };

    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognitionRef.current = recognition;

    return () => {
      if (voiceSearchTimerRef.current !== null) {
        window.clearTimeout(voiceSearchTimerRef.current);
      }
      try {
        recognition.stop();
      } catch {
        setIsListening(false);
      }
    };
  }, [isAiSearch, qParam, userId, hasUser, userConsultasIa]);

  const toggleListening = () => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setIsListening(false);
      return;
    }

    if (isListening) {
      recognition.stop();
      setIsListening(false);
    } else {
      try {
        recognition.start();
        setIsListening(true);
      } catch (err) {
        console.error(err);
        setIsListening(false);
      }
    }
  };

  useEffect(() => {
    let isCancelled = false;
    fetch(`${API_URL}/apps/categorias`)
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (!isCancelled) {
          setCategorias(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAiSearch) {
      const timer = window.setTimeout(() => {
        setDebouncedDraft({ q: qParam, value: searchTerm });
      }, 500);
      return () => window.clearTimeout(timer);
    }
  }, [searchTerm, isAiSearch, qParam]);

  useEffect(() => {
    if (!activeRecKey || !userId) {
      return;
    }

    let isCancelled = false;

    const loadRecommendations = async () => {
      try {
        const res = await apiFetch(`${API_URL}/ai/recommendations/${userId}`);
        const data = res.ok ? await res.json() : [];
        if (!isCancelled) {
          setRecommendations(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!isCancelled) {
          setRecommendations([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadedRecKey(activeRecKey);
        }
      }
    };

    void loadRecommendations();

    return () => {
      isCancelled = true;
    };
  }, [activeRecKey, userId]);

  useEffect(() => {
    if (!compareModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCompareModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compareModalOpen]);

  const toggleCompareApp = (app: AppItem) => {
    setCompareList(prev => {
      if (prev.some(item => item.id === app.id)) {
        return prev.filter(item => item.id !== app.id);
      }
      if (prev.length >= 2) {
        showToast('Puedes comparar hasta 2 aplicaciones a la vez.', 'info');
        return prev;
      }
      return [...prev, app];
    });
  };

  const handleRunCompare = async () => {
    if (compareList.length !== 2) return;
    if (!user) {
      showToast('Inicia sesión para utilizar el Comparador con IA.', 'info');
      return;
    }

    setCompareModalOpen(true);
    setCompareLoading(true);
    setCompareResult(null);

    try {
      const res = await apiFetch(`${API_URL}/ai/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id_1: compareList[0].id,
          app_id_2: compareList[1].id,
          necesidad: compareNeed.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.app_1 && data.app_2) {
        setCompareResult(data as CompareResult);
      } else {
        showToast(data.detail || 'No se pudo generar la comparativa con IA.', 'error');
        setCompareModalOpen(false);
      }
    } catch {
      showToast('Error de conexión al comparar aplicaciones.', 'error');
      setCompareModalOpen(false);
    } finally {
      setCompareLoading(false);
    }
  };

  useEffect(() => {
    if (!aiRequest) {
      return;
    }

    let isCancelled = false;

    const runAiSearch = async () => {
      try {
        const res = await apiFetch(`${API_URL}/ai/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            usuario_id: aiRequest.userId,
            query: aiRequest.query,
            limit: 10
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Error en el servidor');
        if (!isCancelled) {
          setApps(Array.isArray(data) ? data : []);
          if (aiRequest.nextConsultasIa !== null) {
            updateLocalUser({ consultas_ia: aiRequest.nextConsultasIa });
          }
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          showToast(err instanceof Error ? err.message : 'Error en el servidor', 'error');
          setApps([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadedAiNonce(aiRequest.nonce);
        }
      }
    };

    void runAiSearch();

    return () => {
      isCancelled = true;
    };
  }, [aiRequest, updateLocalUser, showToast]);

  useEffect(() => {
    if (showingAiResults) {
      return;
    }

    let isCancelled = false;

    const loadCatalog = async () => {
      try {
        const res = await fetch(`${API_URL}/apps/?${catalogQueryString}`);
        const data = res.ok ? await res.json() : [];
        if (!isCancelled) {
          setApps(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!isCancelled) {
          setApps([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadedCatalogKey(catalogQueryString);
        }
      }
    };

    void loadCatalog();

    return () => {
      isCancelled = true;
    };
  }, [catalogQueryString, showingAiResults]);

  const handleManualSearch = () => {
    const trimmed = searchTerm.trim();
    if (isAiSearch && trimmed) {
      setAiRequest(prev => ({
        query: trimmed,
        nonce: (prev?.nonce ?? 0) + 1,
        userId: userId || 0,
        nextConsultasIa: hasUser ? userConsultasIa + 1 : null
      }));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && isAiSearch) {
      handleManualSearch();
    }
  };

  const maxAiQueries = user?.plan_suscripcion === 'PREMIUM' ? 20 : 3;
  const remainingAiQueries = Math.max(0, maxAiQueries - (user?.consultas_ia || 0));

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', marginBottom: '8px' }}>Explorar Marketplace</h1>
          <p style={{ color: 'var(--text-secondary)' }}>Descubre soluciones de software universitario para tu negocio.</p>
        </div>

        {user && user.rol === 'COMPRADOR' && (
          <button
            onClick={() => {
              const next = !showRecommendations;
              setShowRecommendations(next);
              if (next) {
                setRecNonce(prev => prev + 1);
              } else {
                setRecommendations([]);
              }
            }}
            className={`btn ${showRecommendations ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '30px' }}
          >
            <FontAwesomeIcon icon={faWandMagicSparkles} />
            {showRecommendations ? 'Ocultar Recomendaciones' : 'Recomendarme Apps'}
          </button>
        )}
      </div>

      <div className="market-toolbar" style={{ marginBottom: '32px' }}>
        <div
          className={`form-control ${isAiSearch ? 'ai-search-active-wrapper' : ''}`}
          style={{
            flex: '1 1 400px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '8px 16px',
            background: 'var(--surface-color)',
            border: isAiSearch ? 'none' : '1px solid var(--border-color)',
            borderRadius: '12px',
            transition: 'all 0.3s ease'
          }}
        >
          <FontAwesomeIcon
            icon={isAiSearch ? faWandMagicSparkles : faSearch}
            style={{ color: isAiSearch ? '#8b5cf6' : 'var(--text-secondary)' }}
          />
          <input
            type="text"
            placeholder={isAiSearch ? 'Describe qué tipo de app necesitas...' : 'Buscar aplicación por título...'}
            value={searchTerm}
            onChange={(e) => setSearchDraft({ q: qParam, value: e.target.value })}
            onKeyDown={handleKeyDown}
            style={{
              flex: 1,
              minWidth: 0,
              background: 'transparent',
              border: 'none',
              color: 'var(--text-primary)',
              outline: 'none',
              fontSize: '1.05rem',
              padding: '8px 0'
            }}
          />

          <button
            onClick={toggleListening}
            className="btn-icon"
            style={{
              background: isListening ? 'rgba(239, 68, 68, 0.1)' : 'transparent',
              color: isListening ? '#ef4444' : 'var(--text-secondary)',
              border: 'none',
              padding: '8px',
              borderRadius: '50%',
              cursor: 'pointer',
              transition: 'all 0.3s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="Búsqueda por voz"
          >
            <FontAwesomeIcon icon={faMicrophone} style={{ animation: isListening ? 'pulse 1.5s infinite' : 'none' }} />
          </button>

          {isAiSearch && (
            <button
              onClick={handleManualSearch}
              className="btn btn-primary"
              style={{ padding: '6px 16px', borderRadius: '8px', fontSize: '0.9rem', marginLeft: '4px' }}
            >
              Buscar
            </button>
          )}
        </div>

        <button
          onClick={() => {
            const nextAiMode = !isAiSearch;
            setIsAiSearch(nextAiMode);
            setAiRequest(null);
            setSearchDraft({ q: qParam, value: '' });
            setDebouncedDraft({ q: qParam, value: '' });
            if (!nextAiMode) {
              setLoadedCatalogKey(null);
            }
          }}
          className={`btn ${isAiSearch ? 'btn-primary' : 'btn-outline'}`}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 16px' }}
        >
          <FontAwesomeIcon icon={faWandMagicSparkles} /> {isAiSearch ? 'Búsqueda IA Activa' : 'Usar IA'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <FontAwesomeIcon icon={faFilter} style={{ color: 'var(--text-secondary)' }} />
          <select
            className="form-control"
            style={{ width: 'auto' }}
            value={categoriaId}
            onChange={e => {
              setAiRequest(null);
              setCategorySelection({ param: categoryParam, value: e.target.value });
            }}
          >
            <option value="">Todas las categorías</option>
            {categorias.map(c => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>

          <select
            className="form-control"
            style={{ width: 'auto' }}
            value={ordering}
            onChange={e => {
              setAiRequest(null);
              setOrderingDraft({ sort: sortParam, value: e.target.value });
            }}
          >
            <option value="fecha_desc">Más recientes primero</option>
            <option value="precio_asc">Precio: de menor a mayor</option>
            <option value="precio_desc">Precio: de mayor a menor</option>
            <option value="valoracion_desc">Mejor valoradas</option>
          </select>

          <button
            className={`btn ${soloGradoA ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 16px', height: '100%' }}
            onClick={() => {
              setAiRequest(null);
              setSoloGradoADraft({ param: gradoAParam, value: !soloGradoA });
            }}
            title="Mostrar solo aplicaciones con sello Grado A"
          >
            <FontAwesomeIcon icon={faShieldHalved} /> Solo Grado A
          </button>
        </div>
      </div>

      {isAiSearch && user && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-20px', marginBottom: '16px' }}>
          <span style={{
            background: 'rgba(139, 92, 246, 0.1)',
            color: 'var(--accent)',
            padding: '6px 14px',
            borderRadius: '20px',
            border: '1px solid rgba(139, 92, 246, 0.2)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 0 10px rgba(139, 92, 246, 0.1)'
          }}>
            <FontAwesomeIcon icon={faWandMagicSparkles} />
            Consultas de IA disponibles: {remainingAiQueries} / {maxAiQueries}
          </span>
        </div>
      )}

      <div style={{ marginTop: '24px' }}>
        {user && user.rol === 'COMPRADOR' && showRecommendations && (
          <div style={{ marginBottom: '48px' }} className="animate-fade-in">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
              <div style={{
                background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)',
                borderRadius: '10px',
                padding: '8px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: 700,
                color: 'white'
              }}>
                <FontAwesomeIcon icon={faWandMagicSparkles} /> Recomendado para ti
              </div>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Basado en tu historial de navegación</span>
            </div>

            {loadingRec ? (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', color: 'var(--text-secondary)' }}>
                <FontAwesomeIcon icon={faSpinner} spin /> Calculando recomendaciones...
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
                {recommendations.map(app => {
                  const techs = parseTechnologies(app.tecnologia);
                  const rawCover = getCoverRawUrl(app);
                  const coverImage = buildCoverBackgroundImage(rawCover);
                  return (
                    <div
                      key={`rec-${app.id}`}
                      className="glass-card"
                      style={{
                        padding: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        border: '1px solid rgba(139,92,246,0.25)'
                      }}
                    >
                      <div style={{
                        height: '130px',
                        background: 'var(--surface-hover)',
                        backgroundImage: coverImage,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderBottom: '1px solid var(--border-color)',
                        position: 'relative'
                      }}>
                        {!rawCover && (
                          <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '36px', color: 'var(--border-color)' }} />
                        )}
                        {app.sello_calidad && (
                          <div style={{
                            position: 'absolute',
                            top: '8px',
                            right: '8px',
                            background: 'linear-gradient(135deg, #059669, #10b981)',
                            borderRadius: '8px',
                            padding: '5px 10px',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            boxShadow: '0 2px 10px rgba(16,185,129,0.5)'
                          }}>
                            <FontAwesomeIcon icon={faShieldHalved} /> Verificado
                          </div>
                        )}
                      </div>
                      <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                        <h3 style={{ fontSize: '1.05rem', margin: '0 0 8px 0', lineHeight: 1.3 }}>{app.titulo}</h3>
                        <div style={{
                          background: 'rgba(139,92,246,0.08)',
                          border: '1px solid rgba(139,92,246,0.2)',
                          borderRadius: '6px',
                          padding: '8px 10px',
                          marginBottom: '14px',
                          fontSize: '0.82rem',
                          color: 'var(--accent)',
                          display: 'flex',
                          gap: '7px',
                          alignItems: 'flex-start'
                        }}>
                          <FontAwesomeIcon icon={faWandMagicSparkles} style={{ marginTop: '2px', flexShrink: 0 }} />
                          <span>{app.razon_ia}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <FontAwesomeIcon icon={faMicrochip} style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', flexShrink: 0 }} />
                            {techs.length > 0 ? (
                              techs.map((tech, idx) => (
                                <span
                                  key={`${tech}-${idx}`}
                                  style={{
                                    background: 'rgba(59,130,246,0.1)',
                                    color: 'var(--primary)',
                                    padding: '2px 7px',
                                    borderRadius: '4px',
                                    fontSize: '0.72rem',
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  {tech}
                                </span>
                              ))
                            ) : (
                              <span style={{ fontSize: '0.75rem' }}>No especificada</span>
                            )}
                          </div>
                          <span style={{
                            background: 'rgba(16,185,129,0.1)',
                            color: 'var(--success)',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '0.85rem',
                            fontWeight: 600
                          }}>
                            Bs. {app.precio_venta.toFixed(2)}
                          </span>
                        </div>
                        <Link to={`/app/${app.id}`} className="btn btn-outline" style={{ textAlign: 'center', fontSize: '0.9rem' }}>
                          Ver Detalles
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ borderBottom: '1px solid var(--border-color)', marginTop: '40px', marginBottom: '16px' }}></div>
          </div>
        )}

        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="skeleton-card">
                <div className="skeleton-shimmer"></div>
                <div className="skeleton-img"></div>
                <div className="skeleton-title"></div>
                <div className="skeleton-text"></div>
                <div className="skeleton-text"></div>
                <div className="skeleton-text short"></div>
                <div className="skeleton-btn"></div>
              </div>
            ))}
          </div>
        ) : apps.length === 0 ? (
          <div className="glass-card" style={{ padding: '60px', textAlign: 'center' }}>
            <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '48px', color: 'var(--text-secondary)', marginBottom: '16px' }} />
            <h3 style={{ marginBottom: '8px' }}>No se encontraron resultados</h3>
            <p style={{ color: 'var(--text-secondary)' }}>Intenta con otros términos de búsqueda o cambia la categoría.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
            {apps.map(app => {
              const techs = parseTechnologies(app.tecnologia);
              const rawCover = getCoverRawUrl(app);
              const coverImage = buildCoverBackgroundImage(rawCover);
              return (
                <div key={app.id} className="market-card">
                  <div style={{
                    aspectRatio: '16 / 9',
                    background: 'var(--surface-hover)',
                    backgroundImage: coverImage,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderBottom: '1px solid var(--border-color)',
                    position: 'relative'
                  }}>
                    {!rawCover && <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '48px', color: 'var(--border-color)' }} />}
                    {app.sello_calidad && (
                      <span
                        className="grade-a-badge"
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                        }}
                      >
                        <FontAwesomeIcon icon={faShieldHalved} /> Grado A
                      </span>
                    )}
                  </div>

                  <div style={{ padding: '22px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                      <h3 style={{ fontSize: '1.15rem', margin: 0, lineHeight: 1.3 }}>{app.titulo}</h3>
                      <span
                        className="font-mono"
                        style={{
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: 'var(--success)',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          flexShrink: 0,
                          marginLeft: '12px'
                        }}
                      >
                        Bs. {app.precio_venta.toFixed(2)}
                      </span>
                    </div>

                    {app.razon_ia && (
                      <div className="ai-badge">
                        <FontAwesomeIcon icon={faWandMagicSparkles} style={{ marginTop: '2px' }} />
                        <span>{app.razon_ia}</span>
                      </div>
                    )}

                    <p style={{
                      color: 'var(--text-secondary)',
                      fontSize: '0.9rem',
                      marginBottom: '20px',
                      flex: 1,
                      display: '-webkit-box',
                      WebkitLineClamp: app.razon_ia ? 2 : 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden'
                    }}>
                      {app.descripcion}
                    </p>

                    <div style={{ marginBottom: '18px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                        <FontAwesomeIcon icon={faMicrochip} style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }} />
                        {techs.length > 0 ? (
                          techs.map((tech, idx) => (
                            <span key={`${tech}-${idx}`} className="tech-pill">
                              {tech}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No especificada</span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '20px', fontSize: '0.85rem' }}>
                      <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, color: 'var(--text-secondary)' }}>
                        <FontAwesomeIcon
                          icon={faStar}
                          style={{ color: app.promedio_resenas && app.promedio_resenas > 0 ? '#fbbf24' : 'var(--text-secondary)' }}
                        />{' '}
                        {app.promedio_resenas && app.promedio_resenas > 0 ? app.promedio_resenas.toFixed(1) : 'Nuevo'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <Link to={`/app/${app.id}`} className="btn btn-primary" style={{ flex: 1, textAlign: 'center' }}>
                        Ver Detalles
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleCompareApp(app)}
                        className={`btn ${compareList.some(item => item.id === app.id) ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '10px 12px', flexShrink: 0 }}
                        aria-label={`Comparar ${app.titulo}`}
                        title="Seleccionar para comparar con IA"
                      >
                        <FontAwesomeIcon
                          icon={compareList.some(item => item.id === app.id) ? faCheck : faScaleBalanced}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {compareList.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(920px, calc(100vw - 24px))',
            background: 'var(--surface-color)',
            border: '1px solid var(--primary)',
            borderRadius: '16px',
            padding: '14px 18px',
            boxShadow: 'var(--card-shadow)',
            zIndex: 900,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flex: '1 1 260px' }}>
            <FontAwesomeIcon icon={faScaleBalanced} style={{ color: 'var(--primary)' }} />
            {compareList.map(item => (
              <span
                key={item.id}
                className="tech-pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px' }}
              >
                {item.titulo}
                <button
                  type="button"
                  onClick={() => toggleCompareApp(item)}
                  aria-label={`Quitar ${item.titulo} de la comparativa`}
                  style={{ color: 'inherit', padding: 0, display: 'inline-flex' }}
                >
                  <FontAwesomeIcon icon={faTimes} />
                </button>
              </span>
            ))}
            {compareList.length < 2 && (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Selecciona 1 app más para comparar
              </span>
            )}
          </div>

          <input
            type="text"
            className="form-control"
            value={compareNeed}
            onChange={e => setCompareNeed(e.target.value)}
            placeholder="¿Para qué negocio la necesitas? (opcional)"
            style={{ flex: '1 1 200px', padding: '8px 12px', fontSize: '0.86rem' }}
          />

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setCompareList([]);
                setCompareNeed('');
              }}
            >
              Limpiar
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={compareList.length !== 2 || compareLoading}
              onClick={() => void handleRunCompare()}
            >
              <FontAwesomeIcon icon={faWandMagicSparkles} />
              Comparar con IA
            </button>
          </div>
        </div>
      )}

      {compareModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Comparador de Aplicaciones con IA"
          onClick={() => setCompareModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1100,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(820px, 100%)',
              maxHeight: '88vh',
              overflowY: 'auto',
              background: 'var(--surface-color)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '26px',
              boxShadow: 'var(--card-shadow)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
              <h2 style={{ margin: 0, fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-primary)' }}>
                <FontAwesomeIcon icon={faScaleBalanced} style={{ color: 'var(--primary)' }} />
                Comparador Inteligente de Aplicaciones
              </h2>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                aria-label="Cerrar comparador"
                style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', padding: '6px' }}
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            {compareLoading ? (
              <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '2rem', color: 'var(--primary)', marginBottom: '12px' }} />
                <p style={{ margin: 0 }}>Analizando arquitectura, calidad Grado A y relación precio-valor...</p>
              </div>
            ) : compareResult ? (
              <>
                <div className="table-scroll-container" style={{ marginBottom: '20px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '520px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                        <th style={{ padding: '12px' }}>Criterio</th>
                        <th style={{ padding: '12px', color: 'var(--text-primary)' }}>{compareResult.app_1.titulo}</th>
                        <th style={{ padding: '12px', color: 'var(--text-primary)' }}>{compareResult.app_2.titulo}</th>
                      </tr>
                    </thead>
                    <tbody style={{ fontSize: '0.9rem' }}>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>Precio</td>
                        <td className="font-mono" style={{ padding: '12px', fontWeight: 700, color: 'var(--success)' }}>Bs. {compareResult.app_1.precio_venta.toFixed(2)}</td>
                        <td className="font-mono" style={{ padding: '12px', fontWeight: 700, color: 'var(--success)' }}>Bs. {compareResult.app_2.precio_venta.toFixed(2)}</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>Sello Grado A</td>
                        <td style={{ padding: '12px' }}>{compareResult.app_1.sello_calidad ? 'Verificado' : 'Sin sello'}</td>
                        <td style={{ padding: '12px' }}>{compareResult.app_2.sello_calidad ? 'Verificado' : 'Sin sello'}</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>Puntaje AST</td>
                        <td className="font-mono" style={{ padding: '12px' }}>
                          {compareResult.app_1.puntaje_auditoria !== null ? `${compareResult.app_1.puntaje_auditoria}/100` : 'Sin auditar'}
                        </td>
                        <td className="font-mono" style={{ padding: '12px' }}>
                          {compareResult.app_2.puntaje_auditoria !== null ? `${compareResult.app_2.puntaje_auditoria}/100` : 'Sin auditar'}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>Valoración</td>
                        <td className="font-mono" style={{ padding: '12px' }}>{compareResult.app_1.promedio_resenas.toFixed(1)} ★</td>
                        <td className="font-mono" style={{ padding: '12px' }}>{compareResult.app_2.promedio_resenas.toFixed(1)} ★</td>
                      </tr>
                      <tr>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>Tecnologías</td>
                        <td style={{ padding: '12px' }}>{compareResult.app_1.tecnologia || 'No especificada'}</td>
                        <td style={{ padding: '12px' }}>{compareResult.app_2.tecnologia || 'No especificada'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div
                  className="markdown-reader"
                  style={{
                    background: 'var(--bg-color)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '14px',
                    padding: '18px 20px',
                    marginBottom: '20px',
                  }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{compareResult.analisis}</ReactMarkdown>
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Link to={`/app/${compareResult.app_1.id}`} className="btn btn-outline btn-sm" onClick={() => setCompareModalOpen(false)}>
                    Ir a {compareResult.app_1.titulo}
                  </Link>
                  <Link to={`/app/${compareResult.app_2.id}`} className="btn btn-primary btn-sm" onClick={() => setCompareModalOpen(false)}>
                    Ir a {compareResult.app_2.titulo}
                  </Link>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default Marketplace;
