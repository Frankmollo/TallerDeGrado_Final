import React, { useState, useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faDownload,
  faFilePdf,
  faCheckCircle,
  faSpinner,
  faBoxOpen,
  faStar,
  faCommentDots,
  faStarHalfAlt,
  faKey,
  faCopy
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_URL, apiFetch } from '../config/api';

interface PurchasedApp {
  id: number;
  titulo: string;
  url_codigo: string;
  url_manual: string | null;
}

interface Compra {
  id_transaccion: number;
  monto: number;
  fecha: string;
  estado: string;
  clave_licencia?: string | null;
  tipo_licencia?: string | null;
  aplicacion: PurchasedApp;
}

const MyPurchases: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id;
  const userRole = user?.rol;
  const isBuyer = Boolean(userId && userRole === 'COMPRADOR');
  const [compras, setCompras] = useState<Compra[]>([]);
  const [loading, setLoading] = useState(isBuyer);
  const [downloadingAppId, setDownloadingAppId] = useState<number | null>(null);

  const [reviewAppId, setReviewAppId] = useState<number | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const isSuccess = searchParams.get('success') === 'true';
  const sessionId = searchParams.get('session_id');

  useEffect(() => {
    if (!isBuyer || !userId) {
      return;
    }

    let isCancelled = false;

    const verifyAndLoad = async () => {
      if (isSuccess && sessionId) {
        try {
          await apiFetch(`${API_URL}/stripe/verify-session/${sessionId}`, { method: 'POST' });
        } catch (err) {
          console.error('Error verificando sesión', err);
        }
      }

      try {
        const res = await apiFetch(`${API_URL}/dashboard/compras/${userId}`);
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled) {
            setCompras(Array.isArray(data) ? data : []);
          }
        } else if (!isCancelled) {
          setCompras([]);
        }
      } catch {
        if (!isCancelled) {
          setCompras([]);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void verifyAndLoad();

    return () => {
      isCancelled = true;
    };
  }, [isBuyer, userId, isSuccess, sessionId]);

  if (!user || user.rol !== 'COMPRADOR') return <Navigate to="/marketplace" />;

  const handleDownload = async (appId: number, titulo: string) => {
    setDownloadingAppId(appId);
    try {
      const res = await apiFetch(`${API_URL}/apps/${appId}/download`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { detail?: string };
        showToast(data.detail || 'No se pudo descargar el código fuente.', 'error');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      const match = disposition?.match(/filename="?([^";]+)"?/i);
      const safeTitle = titulo.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || `app_${appId}`;
      const filename = match?.[1] || `${safeTitle}.zip`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      showToast('Error de conexión al descargar el archivo.', 'error');
    } finally {
      setDownloadingAppId(null);
    }
  };

  const submitReview = async () => {
    if (!reviewAppId) return;
    setReviewLoading(true);
    setReviewError('');
    try {
      const res = await apiFetch(`${API_URL}/reviews/?app_id=${reviewAppId}&usuario_id=${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estrellas: reviewStars,
          comentario: reviewText
        })
      });
      const data = await res.json();
      if (res.ok) {
        setReviewAppId(null);
        setReviewText('');
        setReviewStars(5);
        showToast('Reseña guardada con éxito.', 'success');
      } else {
        setReviewError(data.detail || 'Error al guardar la reseña.');
      }
    } catch {
      setReviewError('Error de conexión.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleCopyLicense = async (licenseKey: string) => {
    try {
      await navigator.clipboard.writeText(licenseKey);
      showToast('Clave de licencia copiada al portapapeles.', 'success');
    } catch {
      showToast(`Clave de licencia: ${licenseKey}`, 'info');
    }
  };

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '8px' }}>Mis Compras</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '40px' }}>
        Historial de tus adquisiciones y enlaces de descarga seguros.
      </p>

      {isSuccess && (
        <div className="animate-fade-in" style={{
          background: 'rgba(16,185,129,0.15)',
          border: '1px solid var(--success)',
          borderRadius: '12px',
          padding: '14px 20px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          color: 'var(--success)'
        }}>
          <FontAwesomeIcon icon={faCheckCircle} />
          ¡Compra realizada con éxito! Tu código fuente ya está disponible.
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px' }}>
          <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '32px', color: 'var(--primary)', marginBottom: '16px' }} />
          <p style={{ color: 'var(--text-secondary)' }}>Cargando tus compras...</p>
        </div>
      ) : compras.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px' }}>
          <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '48px', color: 'var(--text-secondary)', marginBottom: '16px' }} />
          <h3 style={{ marginBottom: '8px' }}>Aún no has comprado nada</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            Explora el marketplace para encontrar aplicaciones útiles para ti.
          </p>
          <Link to="/marketplace" className="btn btn-primary">
            Ir al Marketplace
          </Link>
        </div>
      ) : (
        compras.map(compra => (
          <div
            key={compra.id_transaccion}
            className="glass-card animate-fade-in"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '20px' }}
          >
            <div>
              <h3 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>{compra.aplicacion.titulo}</h3>
              <div style={{ display: 'flex', gap: '16px', color: 'var(--text-secondary)', fontSize: '0.9rem', flexWrap: 'wrap' }}>
                <span>Fecha: {new Date(compra.fecha).toLocaleDateString('es-BO')}</span>
                <span>Monto: Bs. {compra.monto.toFixed(2)}</span>
                {compra.estado === 'COMPLETADO' && (
                  <span style={{ color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                    <FontAwesomeIcon icon={faCheckCircle} /> Pago Completado
                  </span>
                )}
              </div>
              {compra.clave_licencia && (
                <div
                  style={{
                    marginTop: '12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '6px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-color)',
                    border: '1px solid var(--border-color)',
                    flexWrap: 'wrap',
                  }}
                >
                  <FontAwesomeIcon icon={faKey} style={{ color: 'var(--primary)', fontSize: '0.85rem' }} />
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Licencia {compra.tipo_licencia || 'COMERCIAL'}:
                  </span>
                  <code className="font-mono" style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                    {compra.clave_licencia}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyLicense(compra.clave_licencia ?? '')}
                    aria-label={`Copiar clave de licencia de ${compra.aplicacion.titulo}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: 'var(--pill-bg)',
                      color: 'var(--pill-text)',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                    }}
                  >
                    <FontAwesomeIcon icon={faCopy} /> Copiar
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {compra.estado === 'COMPLETADO' && (
                <button
                  onClick={() => setReviewAppId(compra.aplicacion.id)}
                  className="btn btn-outline"
                  style={{ background: 'var(--surface)', borderColor: '#fbbf24', color: '#fbbf24' }}
                >
                  <FontAwesomeIcon icon={faStar} /> Dejar Reseña
                </button>
              )}
              <Link to={`/app/${compra.aplicacion.id}`} className="btn btn-outline" style={{ background: 'var(--surface)' }}>
                <FontAwesomeIcon icon={faFilePdf} /> Ver Detalles
              </Link>
              <button
                type="button"
                onClick={() => handleDownload(compra.aplicacion.id, compra.aplicacion.titulo)}
                disabled={downloadingAppId === compra.aplicacion.id}
                className="btn btn-primary"
              >
                {downloadingAppId === compra.aplicacion.id ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} spin /> Descargando...
                  </>
                ) : (
                  <>
                    <FontAwesomeIcon icon={faDownload} /> Descargar Código
                  </>
                )}
              </button>
            </div>
          </div>
        ))
      )}

      {reviewAppId !== null && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '24px'
        }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '500px', padding: '32px' }}>
            <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FontAwesomeIcon icon={faCommentDots} /> Califica la aplicación
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', gap: '8px', fontSize: '24px', alignItems: 'center' }}>
                <span style={{ fontWeight: 'bold', color: '#fbbf24', minWidth: '40px' }}>{reviewStars.toFixed(1)}</span>
                {[1, 2, 3, 4, 5].map(star => (
                  <FontAwesomeIcon
                    key={star}
                    icon={star <= reviewStars ? faStar : (star - 0.5 === reviewStars ? faStarHalfAlt : faStar)}
                    style={{ color: star <= Math.ceil(reviewStars) ? '#fbbf24' : 'var(--border-color)', transition: 'color 0.2s' }}
                  />
                ))}
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="0.5"
                value={reviewStars}
                onChange={e => setReviewStars(parseFloat(e.target.value))}
                style={{ width: '100%', cursor: 'pointer', accentColor: '#fbbf24' }}
              />
            </div>

            <textarea
              className="form-control"
              rows={4}
              placeholder="¿Qué te pareció el código? ¿Fue fácil de implementar?"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              style={{ marginBottom: '16px', width: '100%' }}
            />

            {reviewError && <p style={{ color: '#ef4444', fontSize: '0.9rem', marginBottom: '16px' }}>{reviewError}</p>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button className="btn btn-outline" onClick={() => setReviewAppId(null)} disabled={reviewLoading}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={submitReview} disabled={reviewLoading || !reviewText.trim()}>
                {reviewLoading ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Enviar Reseña'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyPurchases;
