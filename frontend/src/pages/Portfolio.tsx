import React, { useEffect, useState, useCallback } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faEdit,
  faEye,
  faPlus,
  faTrash,
  faToggleOn,
  faToggleOff,
  faSave,
  faTimes,
  faSpinner,
  faCheckCircle,
  faExclamationCircle,
  faBoxOpen,
  faCrown,
  faRobot,
  faFileAlt,
  faCloudUploadAlt
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';
import { API_URL, apiFetch } from '../config/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const BASIC_PLAN_APP_LIMIT = 5;

interface PortfolioApp {
  id: number;
  titulo: string;
  descripcion: string;
  tecnologia: string | null;
  precio_venta: number;
  estado: string;
  visitas: number;
  sello_calidad: boolean;
  fecha_publicacion: string;
  ventas: number;
  ingresos: number;
  manual_markdown: string | null;
}

interface EditForm {
  titulo: string;
  descripcion: string;
  precio_venta: string;
  tecnologia: string;
}

interface StatusStyle {
  color: string;
  bg: string;
  label: string;
}

const APP_STATUS_STYLES: Record<string, StatusStyle> = {
  ACTIVA: { color: 'var(--success)', bg: 'rgba(16,185,129,0.12)', label: 'Activa' },
  INACTIVA: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', label: 'Inactiva' },
  EN_REVISION: { color: '#6366f1', bg: 'rgba(99,102,241,0.12)', label: 'En Revisión' }
};

const parseTechnologies = (tecnologia?: string | null): string[] =>
  (tecnologia || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

const renderStatusBadge = (estado: string) => {
  const status = APP_STATUS_STYLES[estado] || {
    color: 'var(--text-secondary)',
    bg: 'transparent',
    label: estado
  };
  return (
    <span style={{
      padding: '4px 10px',
      borderRadius: '6px',
      fontSize: '0.78rem',
      fontWeight: 700,
      background: status.bg,
      color: status.color
    }}>
      {status.label}
    </span>
  );
};

const Portfolio: React.FC = () => {
  const { user } = useAuth();
  const [apps, setApps] = useState<PortfolioApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [toastErr, setToastErr] = useState('');

  const [editApp, setEditApp] = useState<PortfolioApp | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    titulo: '',
    descripcion: '',
    precio_venta: '',
    tecnologia: ''
  });
  const [saving, setSaving] = useState(false);

  const [deleteApp, setDeleteApp] = useState<PortfolioApp | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [aiModalApp, setAiModalApp] = useState<PortfolioApp | null>(null);
  const [analyzingQuality, setAnalyzingQuality] = useState(false);
  const [generatingManual, setGeneratingManual] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [manualText, setManualText] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const [updateApp, setUpdateApp] = useState<PortfolioApp | null>(null);
  const [updateFile, setUpdateFile] = useState<File | null>(null);
  const [updating, setUpdating] = useState(false);

  const showToast = useCallback((msg: string, isError = false) => {
    if (isError) {
      setToastErr(msg);
    } else {
      setToast(msg);
    }
    window.setTimeout(() => {
      setToast('');
      setToastErr('');
    }, 3500);
  }, []);

  const fetchPortfolio = useCallback(async () => {
    if (!user || user.rol !== 'VENDEDOR') {
      setLoading(false);
      return;
    }

    try {
      const res = await apiFetch(`${API_URL}/apps/portfolio/${user.id}`);
      if (res.ok) {
        const data = await res.json();
        setApps(Array.isArray(data) ? data : []);
      } else {
        showToast('Error al cargar el portafolio', true);
      }
    } catch {
      showToast('Error de conexión al cargar el portafolio', true);
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    fetchPortfolio();
  }, [fetchPortfolio]);

  if (!user || user.rol !== 'VENDEDOR') return <Navigate to="/marketplace" />;

  const esBasic = user.plan_suscripcion === 'BASICO';
  const limiteAlcanzado = esBasic && apps.length >= BASIC_PLAN_APP_LIMIT;

  const openEdit = (app: PortfolioApp) => {
    setEditApp(app);
    setEditForm({
      titulo: app.titulo,
      descripcion: app.descripcion,
      precio_venta: app.precio_venta.toString(),
      tecnologia: app.tecnologia || ''
    });
  };

  const handleSaveEdit = async () => {
    if (!editApp) return;

    const parsedPrice = parseFloat(editForm.precio_venta);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      showToast('Ingresa un precio de venta válido', true);
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(`${API_URL}/apps/${editApp.id}?seller_id=${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titulo: editForm.titulo,
          descripcion: editForm.descripcion,
          precio_venta: parsedPrice,
          tecnologia: editForm.tecnologia
        })
      });
      if (res.ok) {
        setEditApp(null);
        showToast('Aplicación actualizada correctamente');
        fetchPortfolio();
      } else {
        const data = await res.json();
        showToast(data.detail || 'Error al guardar', true);
      }
    } catch {
      showToast('Error de conexión al guardar', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (app: PortfolioApp) => {
    try {
      const res = await apiFetch(`${API_URL}/apps/${app.id}/toggle?seller_id=${user.id}`, {
        method: 'PATCH'
      });
      if (res.ok) {
        const nextStatus = app.estado === 'ACTIVA' ? 'Inactiva' : 'Activa';
        showToast(`App marcada como ${nextStatus}`);
        fetchPortfolio();
      } else {
        showToast('Error al cambiar estado', true);
      }
    } catch {
      showToast('Error de conexión al cambiar estado', true);
    }
  };

  const handleDelete = async () => {
    if (!deleteApp) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`${API_URL}/apps/${deleteApp.id}?seller_id=${user.id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setDeleteApp(null);
        showToast('Aplicación eliminada');
        fetchPortfolio();
      } else {
        const data = await res.json();
        setDeleteApp(null);
        showToast(data.detail || 'No se pudo eliminar', true);
      }
    } catch {
      showToast('Error de conexión al eliminar', true);
    } finally {
      setDeleting(false);
    }
  };

  const handleAnalyzeQuality = async () => {
    if (!aiModalApp) return;
    setAnalyzingQuality(true);
    try {
      const res = await apiFetch(`${API_URL}/ai/analyze-quality/${aiModalApp.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: user.id })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.sello_calidad ? '¡Felicidades! Obtuviste el Sello Grado A' : 'Auditoría completada. No se obtuvo el sello.');
        setAiModalApp({ ...aiModalApp, sello_calidad: data.sello_calidad });
        fetchPortfolio();
      } else {
        showToast(data.detail || 'Error al auditar', true);
      }
    } catch {
      showToast('Error de conexión al auditar', true);
    } finally {
      setAnalyzingQuality(false);
    }
  };

  const handleGenerateManual = async () => {
    if (!aiModalApp) return;
    setGeneratingManual(true);
    try {
      const res = await apiFetch(`${API_URL}/ai/generate-manual/${aiModalApp.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: user.id })
      });
      const data = await res.json();
      if (res.ok) {
        setManualText(data.manual_markdown);
        showToast('Manual generado exitosamente');
        fetchPortfolio();
      } else {
        showToast(data.detail || 'Error al generar manual', true);
      }
    } catch {
      showToast('Error de conexión al generar manual', true);
    } finally {
      setGeneratingManual(false);
    }
  };

  const handleSaveManual = async () => {
    if (!aiModalApp) return;
    setSavingManual(true);
    try {
      const res = await apiFetch(`${API_URL}/apps/${aiModalApp.id}?seller_id=${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manual_markdown: manualText })
      });
      if (res.ok) {
        showToast('Manual guardado correctamente');
        setAiModalApp({ ...aiModalApp, manual_markdown: manualText });
        fetchPortfolio();
      } else {
        const data = await res.json();
        showToast(data.detail || 'Error al guardar manual', true);
      }
    } catch {
      showToast('Error de conexión al guardar manual', true);
    } finally {
      setSavingManual(false);
    }
  };

  const handleUpdateZip = async () => {
    if (!updateApp || !updateFile) return;
    setUpdating(true);
    try {
      const formData = new FormData();
      formData.append('seller_id', user.id.toString());
      formData.append('codigo_zip', updateFile);

      const res = await apiFetch(`${API_URL}/apps/${updateApp.id}/update-zip`, {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        setUpdateApp(null);
        setUpdateFile(null);
        showToast('¡Nueva versión subida! Se ha notificado a los compradores.');
        fetchPortfolio();
      } else {
        const data = await res.json();
        showToast(data.detail || 'Error al actualizar versión', true);
      }
    } catch {
      showToast('Error de conexión al actualizar versión', true);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
      {toast && (
        <div className="animate-fade-in" style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 1000,
          background: 'rgba(16,185,129,0.9)',
          color: 'white',
          padding: '14px 20px',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)'
        }}>
          <FontAwesomeIcon icon={faCheckCircle} /> {toast}
        </div>
      )}

      {toastErr && (
        <div className="animate-fade-in" style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 1000,
          background: 'rgba(239,68,68,0.9)',
          color: 'white',
          padding: '14px 20px',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)'
        }}>
          <FontAwesomeIcon icon={faExclamationCircle} /> {toastErr}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '36px' }}>
        <div>
          <h1 style={{ fontSize: '2.2rem', marginBottom: '8px' }}>Mis Aplicaciones</h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            Gestiona tus apps publicadas.
            {esBasic && (
              <span style={{ marginLeft: '12px', color: '#f59e0b', fontSize: '0.88rem' }}>
                Plan BÁSICO: {apps.length}/{BASIC_PLAN_APP_LIMIT} apps
              </span>
            )}
          </p>
        </div>

        {limiteAlcanzado ? (
          <div style={{ position: 'relative' }}>
            <button className="btn btn-outline" disabled style={{ opacity: 0.5, cursor: 'not-allowed' }}>
              <FontAwesomeIcon icon={faPlus} /> Subir App
            </button>
            <div style={{
              position: 'absolute',
              right: 0,
              top: '110%',
              background: 'var(--surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '10px 14px',
              whiteSpace: 'nowrap',
              fontSize: '0.82rem',
              color: 'var(--text-secondary)',
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
              zIndex: 10
            }}>
              <FontAwesomeIcon icon={faCrown} style={{ color: '#f59e0b', marginRight: '6px' }} />
              Actualiza a <strong>PREMIUM</strong> para subir más apps
            </div>
          </div>
        ) : (
          <Link to="/upload" className="btn btn-primary">
            <FontAwesomeIcon icon={faPlus} /> Subir App
          </Link>
        )}
      </div>

      <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
              {['Aplicación', 'Tecnologías', 'Estado', 'Visitas', 'Ventas', 'Ingresos', 'Acciones'].map(heading => (
                <th key={heading} style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.85rem' }}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: '10px' }} />
                  Cargando tus aplicaciones...
                </td>
              </tr>
            ) : apps.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '60px', textAlign: 'center' }}>
                  <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '40px', color: 'var(--text-secondary)', marginBottom: '16px', display: 'block' }} />
                  <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>Todavía no tienes aplicaciones publicadas.</p>
                  <Link to="/upload" className="btn btn-primary" style={{ display: 'inline-flex' }}>
                    <FontAwesomeIcon icon={faPlus} /> Subir mi primera app
                  </Link>
                </td>
              </tr>
            ) : (
              apps.map(app => (
                <tr
                  key={app.id}
                  style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-hover)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                >
                  <td style={{ padding: '14px 18px' }}>
                    <div style={{ fontWeight: 600, marginBottom: '2px' }}>{app.titulo}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {new Date(app.fecha_publicacion).toLocaleDateString('es-BO')}
                    </div>
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {parseTechnologies(app.tecnologia).slice(0, 3).map((tech, idx) => (
                        <span
                          key={`${tech}-${idx}`}
                          style={{
                            background: 'rgba(59,130,246,0.1)',
                            color: 'var(--primary)',
                            borderRadius: '4px',
                            padding: '2px 6px',
                            fontSize: '0.72rem'
                          }}
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: '14px 18px' }}>{renderStatusBadge(app.estado)}</td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                    <FontAwesomeIcon icon={faEye} style={{ marginRight: '6px' }} />{app.visitas}
                  </td>
                  <td style={{ padding: '14px 18px' }}>{app.ventas}</td>
                  <td style={{ padding: '14px 18px', color: 'var(--success)', fontWeight: 600 }}>
                    Bs. {app.ingresos.toFixed(2)}
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => openEdit(app)}
                        className="btn btn-outline btn-sm"
                        title="Editar"
                        style={{ padding: '6px 10px' }}
                      >
                        <FontAwesomeIcon icon={faEdit} />
                      </button>
                      <button
                        onClick={() => { setAiModalApp(app); setManualText(app.manual_markdown || ''); }}
                        className="btn btn-outline btn-sm"
                        title="Gestión de IA"
                        style={{ padding: '6px 10px', color: '#8b5cf6', borderColor: 'rgba(139,92,246,0.3)' }}
                      >
                        <FontAwesomeIcon icon={faRobot} />
                      </button>
                      <button
                        onClick={() => handleToggle(app)}
                        className="btn btn-outline btn-sm"
                        title={app.estado === 'ACTIVA' ? 'Desactivar' : 'Activar'}
                        style={{ padding: '6px 10px', color: app.estado === 'ACTIVA' ? 'var(--success)' : '#f59e0b' }}
                      >
                        <FontAwesomeIcon icon={app.estado === 'ACTIVA' ? faToggleOn : faToggleOff} />
                      </button>
                      <button
                        onClick={() => setUpdateApp(app)}
                        className="btn btn-outline btn-sm"
                        title="Subir Nueva Versión"
                        style={{ padding: '6px 10px', color: '#3b82f6', borderColor: 'rgba(59,130,246,0.3)' }}
                      >
                        <FontAwesomeIcon icon={faCloudUploadAlt} />
                      </button>
                      <button
                        onClick={() => setDeleteApp(app)}
                        className="btn btn-outline btn-sm"
                        title="Eliminar"
                        style={{ padding: '6px 10px', color: '#ef4444', borderColor: '#ef444440' }}
                      >
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editApp && (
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
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '560px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0 }}>Editar: {editApp.titulo}</h3>
              <button onClick={() => setEditApp(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>
            <div className="form-group">
              <label className="form-label">Título</label>
              <input
                type="text"
                className="form-control"
                value={editForm.titulo}
                onChange={e => setEditForm(prev => ({ ...prev, titulo: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Descripción</label>
              <textarea
                className="form-control"
                rows={3}
                value={editForm.descripcion}
                onChange={e => setEditForm(prev => ({ ...prev, descripcion: e.target.value }))}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Precio (Bs.)</label>
                <input
                  type="number"
                  className="form-control"
                  min="0"
                  step="0.01"
                  value={editForm.precio_venta}
                  onChange={e => setEditForm(prev => ({ ...prev, precio_venta: e.target.value }))}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Tecnologías</label>
                <input
                  type="text"
                  className="form-control"
                  value={editForm.tecnologia}
                  onChange={e => setEditForm(prev => ({ ...prev, tecnologia: e.target.value }))}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '28px' }}>
              <button onClick={() => setEditApp(null)} className="btn btn-outline">Cancelar</button>
              <button onClick={handleSaveEdit} className="btn btn-primary" disabled={saving}>
                {saving ? <><FontAwesomeIcon icon={faSpinner} spin /> Guardando...</> : <><FontAwesomeIcon icon={faSave} /> Guardar</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteApp && (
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
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '420px', textAlign: 'center' }}>
            <FontAwesomeIcon icon={faTrash} style={{ fontSize: '48px', color: '#ef4444', marginBottom: '16px' }} />
            <h3 style={{ marginBottom: '12px' }}>¿Eliminar aplicación?</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '28px' }}>
              "<strong>{deleteApp.titulo}</strong>" se eliminará permanentemente. Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button onClick={() => setDeleteApp(null)} className="btn btn-outline">Cancelar</button>
              <button
                onClick={handleDelete}
                className="btn btn-primary"
                disabled={deleting}
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
              >
                {deleting ? <><FontAwesomeIcon icon={faSpinner} spin /> Eliminando...</> : <><FontAwesomeIcon icon={faTrash} /> Sí, eliminar</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {updateApp && (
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
                <FontAwesomeIcon icon={faCloudUploadAlt} color="#3b82f6" />
                Subir Nueva Versión
              </h3>
              <button
                onClick={() => { setUpdateApp(null); setUpdateFile(null); }}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.95rem' }}>
              Selecciona el nuevo archivo <strong>.zip o .rar</strong> para la aplicación "<strong>{updateApp.titulo}</strong>". Al guardarlo, notificaremos automáticamente por la campanita y Push a todos los compradores.
            </p>

            <div className="form-group">
              <label className="form-label">Archivo de Código (.zip / .rar)</label>
              <input
                type="file"
                className="form-control"
                accept=".zip,.rar"
                onChange={e => setUpdateFile(e.target.files?.[0] || null)}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '28px' }}>
              <button onClick={() => { setUpdateApp(null); setUpdateFile(null); }} className="btn btn-outline">Cancelar</button>
              <button onClick={handleUpdateZip} className="btn btn-primary" disabled={updating || !updateFile}>
                {updating ? <><FontAwesomeIcon icon={faSpinner} spin /> Subiendo...</> : <><FontAwesomeIcon icon={faCloudUploadAlt} /> Guardar Versión</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {aiModalApp && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faRobot} color="#8b5cf6" />
                Gestión de IA para: {aiModalApp.titulo}
              </h3>
              <button onClick={() => setAiModalApp(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '24px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '1.2rem' }}>Auditoría de Código (Sello Grado A)</h4>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                    La IA evaluará la arquitectura de tu código fuente. Si está bien estructurado, obtendrás el sello de calidad.
                  </p>
                </div>
                <div style={{ textAlign: 'right', minWidth: '180px' }}>
                  {aiModalApp.sello_calidad ? (
                    <div style={{ color: 'var(--success)', fontWeight: 'bold', marginBottom: '12px' }}>
                      <FontAwesomeIcon icon={faCheckCircle} /> Sello Otorgado
                    </div>
                  ) : (
                    <div style={{ color: 'var(--text-secondary)', marginBottom: '12px', fontSize: '0.9rem' }}>Aún no auditado</div>
                  )}
                  <button onClick={handleAnalyzeQuality} disabled={analyzingQuality} className="btn btn-outline" style={{ width: '100%' }}>
                    {analyzingQuality ? <><FontAwesomeIcon icon={faSpinner} spin /> Auditando...</> : 'Solicitar Auditoría'}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '1.2rem' }}>Generador de Manual Técnico</h4>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                    La IA escribirá la documentación leyendo tu código (formato Markdown).
                  </p>
                </div>
                <button
                  onClick={handleGenerateManual}
                  disabled={generatingManual}
                  className="btn btn-outline"
                  style={{ color: '#8b5cf6', borderColor: '#8b5cf6', minWidth: '180px' }}
                >
                  {generatingManual ? <><FontAwesomeIcon icon={faSpinner} spin /> Escribiendo...</> : <><FontAwesomeIcon icon={faFileAlt} /> Generar Manual</>}
                </button>
              </div>

              {manualText.length > 0 && (
                <div className="animate-fade-in">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--primary)', margin: 0 }}>
                      {showPreview ? 'Vista Previa HTML (Comprador)' : 'Editor Markdown (Modificable)'}
                    </label>
                    <button onClick={() => setShowPreview(!showPreview)} className="btn btn-outline btn-sm" style={{ padding: '6px 12px' }}>
                      <FontAwesomeIcon icon={showPreview ? faEdit : faEye} style={{ marginRight: '6px' }} />
                      {showPreview ? 'Volver a Editar' : 'Ver Vista Previa'}
                    </button>
                  </div>

                  {showPreview ? (
                    <div className="markdown-reader" style={{ background: 'rgba(0,0,0,0.3)', padding: '24px', borderRadius: '8px', border: '1px solid var(--border-color)', height: '350px', overflowY: 'auto' }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {manualText}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <textarea
                      className="form-control"
                      rows={14}
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      style={{ fontFamily: 'monospace', fontSize: '0.95rem', background: 'rgba(0,0,0,0.2)' }}
                    ></textarea>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
                    <button onClick={handleSaveManual} disabled={savingManual} className="btn btn-primary" style={{ padding: '12px 24px' }}>
                      {savingManual ? <><FontAwesomeIcon icon={faSpinner} spin /> Guardando...</> : <><FontAwesomeIcon icon={faSave} /> Guardar Documentación</>}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Portfolio;
