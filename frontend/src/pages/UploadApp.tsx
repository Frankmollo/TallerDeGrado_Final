import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faUpload,
  faFileCode,
  faImage,
  faTimes,
  faSpinner,
  faPlus,
  faCheckCircle,
  faExclamationCircle,
  faRobot
} from '@fortawesome/free-solid-svg-icons';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL, apiFetch } from '../config/api';

interface Categoria {
  id: number;
  nombre: string;
  icono: string;
}

interface PriceSuggestionModalState {
  open: boolean;
  data: string | null;
}

const SUGGESTED_TECHNOLOGIES = [
  'React',
  'Vue',
  'Angular',
  'Python',
  'FastAPI',
  'Node.js',
  'Laravel',
  'Django',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Java',
  'Spring',
  'Flutter'
];

const MAX_IMAGES = 5;

const UploadApp: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [titulo, setTitulo] = useState('');
  const [descripcion, setDesc] = useState('');
  const [precio, setPrecio] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [categoriaId, setCatId] = useState('');
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [tecnologias, setTechs] = useState<string[]>([]);
  const [techInput, setTechInput] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [imagenes, setImagenes] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [exito, setExito] = useState(false);
  const [sugiriendo, setSugiriendo] = useState(false);
  const [sugerenciaModal, setSugerenciaModal] = useState<PriceSuggestionModalState>({
    open: false,
    data: null
  });

  const redirectTimerRef = useRef<number | null>(null);
  const progressIntervalRef = useRef<number | null>(null);

  const imagePreviewUrls = useMemo(
    () => imagenes.map(file => URL.createObjectURL(file)),
    [imagenes]
  );

  useEffect(() => {
    return () => {
      imagePreviewUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [imagePreviewUrls]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
      if (progressIntervalRef.current !== null) {
        window.clearInterval(progressIntervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/apps/categorias`)
      .then(res => (res.ok ? res.json() : []))
      .then(data => setCategorias(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  if (!user || user.rol !== 'VENDEDOR') return <Navigate to="/marketplace" />;

  const addTech = (tech: string) => {
    const trimmed = tech.trim();
    if (trimmed && !tecnologias.includes(trimmed)) {
      setTechs(prev => [...prev, trimmed]);
    }
    setTechInput('');
  };

  const removeTech = (tech: string) => {
    setTechs(prev => prev.filter(item => item !== tech));
  };

  const handleTechKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTech(techInput);
    }
  };

  const handleImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setImagenes(prev => [...prev, ...files].slice(0, MAX_IMAGES));
  };

  const removeImage = (idx: number) => {
    setImagenes(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSuggestPrice = async () => {
    if (!titulo || !descripcion || tecnologias.length === 0) {
      setError('Completa Título, Descripción y Tecnologías para usar la IA.');
      return;
    }

    setSugiriendo(true);
    setError('');
    try {
      const form = new FormData();
      form.append('usuario_id', user.id.toString());
      form.append('titulo', titulo);
      form.append('descripcion', descripcion);
      form.append('tecnologia', tecnologias.join(', '));
      if (zipFile) {
        form.append('codigo_zip', zipFile);
      }

      const res = await apiFetch(`${API_URL}/ai/suggest-price`, {
        method: 'POST',
        body: form
      });
      const data = await res.json();
      if (res.ok) {
        setSugerenciaModal({ open: true, data: data.sugerencia });
      } else {
        setError(data.detail || 'Error al sugerir precio.');
      }
    } catch {
      setError('Error de conexión con la IA.');
    } finally {
      setSugiriendo(false);
    }
  };

  const clearProgressInterval = () => {
    if (progressIntervalRef.current !== null) {
      window.clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!zipFile) {
      setError('Debes subir el archivo de código fuente (.zip).');
      return;
    }
    if (!categoriaId) {
      setError('Selecciona una categoría.');
      return;
    }
    if (tecnologias.length === 0) {
      setError('Agrega al menos una tecnología.');
      return;
    }

    setUploading(true);
    setProgress(10);

    const form = new FormData();
    form.append('titulo', titulo);
    form.append('descripcion', descripcion);
    form.append('tecnologia', tecnologias.join(', '));
    form.append('precio_venta', precio);
    form.append('categoria_id', categoriaId);
    form.append('vendedor_id', user.id.toString());
    const trimmedDemoUrl = demoUrl.trim();
    if (trimmedDemoUrl) {
      form.append('demo_url', trimmedDemoUrl);
    }
    form.append('codigo_zip', zipFile);
    imagenes.forEach(img => form.append('imagenes', img));

    clearProgressInterval();
    progressIntervalRef.current = window.setInterval(() => {
      setProgress(prev => Math.min(prev + 10, 85));
    }, 400);

    try {
      const res = await apiFetch(`${API_URL}/apps/`, { method: 'POST', body: form });
      clearProgressInterval();
      setProgress(100);

      if (res.ok) {
        setExito(true);
        redirectTimerRef.current = window.setTimeout(() => {
          navigate('/portfolio');
        }, 2500);
      } else {
        const data = await res.json();
        setError(data.detail || 'Error al subir la aplicación.');
        setProgress(0);
      }
    } catch {
      clearProgressInterval();
      setError('No se pudo conectar con el servidor.');
      setProgress(0);
    } finally {
      setUploading(false);
    }
  };

  if (exito) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '40px', textAlign: 'center' }}>
        <div className="animate-fade-in">
          <FontAwesomeIcon icon={faCheckCircle} style={{ fontSize: '80px', color: 'var(--success)', marginBottom: '24px' }} />
          <h2 style={{ fontSize: '2rem', marginBottom: '12px' }}>¡App subida exitosamente!</h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '420px', lineHeight: 1.6 }}>
            Tu aplicación está en revisión. La <strong>Inteligencia Artificial</strong> está analizando la calidad del código (Sello Grado A) y generando la documentación técnica en segundo plano.
          </p>
          <p style={{ color: 'var(--text-secondary)', marginTop: '16px', fontSize: '0.9rem' }}>
            Redirigiendo a tu portafolio...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '40px 24px', flex: 1 }}>
      {(sugiriendo || sugerenciaModal.open) && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(8px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <div className="glass-card animate-fade-in" style={{ maxWidth: '540px', width: '90%', padding: '40px', textAlign: 'center', position: 'relative', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' }}>
            {sugiriendo ? (
              <>
                <FontAwesomeIcon icon={faRobot} bounce style={{ fontSize: '56px', color: '#8b5cf6', marginBottom: '24px' }} />
                <h3 style={{ fontSize: '1.6rem', marginBottom: '16px' }}>La IA está analizando tu proyecto...</h3>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.6 }}>
                  Extrayendo información clave del <strong>Título</strong>, <strong>Descripción</strong> y las <strong>Tecnologías</strong> seleccionadas.
                </p>
                {zipFile ? (
                  <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '12px 16px', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                    <p style={{ color: 'var(--success)', fontWeight: 600, fontSize: '0.95rem', margin: 0 }}>
                      <FontAwesomeIcon icon={faCheckCircle} /> Leyendo la arquitectura interna del ZIP ({zipFile.name}) para sugerir un precio de máxima precisión.
                    </p>
                  </div>
                ) : (
                  <div style={{ background: 'rgba(245, 158, 11, 0.1)', padding: '12px 16px', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                    <p style={{ color: '#fbbf24', fontSize: '0.95rem', margin: 0, fontWeight: 500 }}>
                      <FontAwesomeIcon icon={faExclamationCircle} /> Nota: No has subido el archivo ZIP. El análisis se basará únicamente en el texto descriptivo. Para mayor exactitud, adjunta el código fuente.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={() => setSugerenciaModal({ open: false, data: null })}
                  style={{
                    position: 'absolute',
                    top: '20px',
                    right: '20px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '1.4rem'
                  }}
                >
                  <FontAwesomeIcon icon={faTimes} />
                </button>
                <FontAwesomeIcon icon={faRobot} style={{ fontSize: '56px', color: 'var(--success)', marginBottom: '24px' }} />
                <h3 style={{ fontSize: '1.6rem', marginBottom: '20px' }}>Análisis Completado</h3>
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '24px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '32px', textAlign: 'left' }}>
                  <p style={{ fontSize: '1.1rem', lineHeight: 1.6, color: 'var(--text-primary)', margin: 0 }}>
                    {sugerenciaModal.data}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setSugerenciaModal({ open: false, data: null })}
                  style={{ width: '100%', padding: '14px', fontSize: '1.1rem' }}
                >
                  Aceptar y Continuar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div style={{ maxWidth: '820px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '2.2rem', marginBottom: '8px' }}>Subir Nueva Aplicación</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '36px' }}>
          Comparte tu proyecto y monetiza tu trabajo académico.
        </p>

        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid #ef4444',
            borderRadius: '10px',
            padding: '14px 18px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: '#ef4444'
          }}>
            <FontAwesomeIcon icon={faExclamationCircle} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="glass-card">
          <div className="form-group">
            <label className="form-label">Título del proyecto *</label>
            <input
              type="text"
              className="form-control"
              required
              value={titulo}
              onChange={e => setTitulo(e.target.value)}
              placeholder="ej. Sistema de Gestión Farmacéutica"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Descripción técnica *</label>
            <textarea
              className="form-control"
              required
              rows={4}
              value={descripcion}
              onChange={e => setDesc(e.target.value)}
              placeholder="Describe qué hace tu software y qué problema resuelve..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Categoría *</label>
              <select
                className="form-control"
                required
                value={categoriaId}
                onChange={e => setCatId(e.target.value)}
                style={{ appearance: 'none' }}
              >
                <option value="">-- Seleccionar categoría --</option>
                {categorias.map(categoria => (
                  <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Precio de venta (Bs.) *</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="number"
                  className="form-control"
                  required
                  min="0"
                  step="0.01"
                  value={precio}
                  onChange={e => setPrecio(e.target.value)}
                  placeholder="ej. 250.00"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={handleSuggestPrice}
                  disabled={sugiriendo}
                  className="btn btn-outline"
                  style={{ padding: '0 16px' }}
                  title="Sugerir precio con IA"
                >
                  {sugiriendo ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faRobot} />}
                </button>
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '20px' }}>
            <label className="form-label">Tecnologías *</label>
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '10px 14px',
              background: 'var(--surface)',
              minHeight: '52px',
              alignItems: 'center'
            }}>
              {tecnologias.map(tech => (
                <span
                  key={tech}
                  style={{
                    background: 'rgba(59,130,246,0.15)',
                    color: 'var(--primary)',
                    border: '1px solid rgba(59,130,246,0.3)',
                    borderRadius: '20px',
                    padding: '4px 12px',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {tech}
                  <button
                    type="button"
                    onClick={() => removeTech(tech)}
                    style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '0', lineHeight: 1 }}
                  >
                    <FontAwesomeIcon icon={faTimes} style={{ fontSize: '0.75rem' }} />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={techInput}
                onChange={e => setTechInput(e.target.value)}
                onKeyDown={handleTechKey}
                placeholder={tecnologias.length === 0 ? 'Escribe y presiona Enter o coma...' : ''}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  flex: 1,
                  minWidth: '150px'
                }}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              {SUGGESTED_TECHNOLOGIES.filter(tech => !tecnologias.includes(tech)).slice(0, 8).map(tech => (
                <button
                  key={tech}
                  type="button"
                  onClick={() => addTech(tech)}
                  style={{
                    background: 'var(--surface-hover)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px',
                    padding: '3px 10px',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  <FontAwesomeIcon icon={faPlus} style={{ marginRight: '4px', fontSize: '0.65rem' }} />
                  {tech}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">URL de Demo en Vivo (Opcional)</label>
            <input
              type="url"
              className="form-control"
              value={demoUrl}
              onChange={e => setDemoUrl(e.target.value)}
              placeholder="https://mi-demo.vercel.app (opcional)"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '8px' }}>
            <label style={{
              border: `2px dashed ${zipFile ? 'var(--primary)' : 'var(--border-color)'}`,
              borderRadius: '12px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              display: 'block',
              background: zipFile ? 'rgba(59,130,246,0.05)' : 'transparent',
              transition: 'all 0.2s'
            }}>
              <input
                type="file"
                accept=".zip"
                onChange={e => setZipFile(e.target.files?.[0] || null)}
                style={{ display: 'none' }}
              />
              <FontAwesomeIcon icon={faFileCode} style={{ fontSize: '32px', color: 'var(--primary)', marginBottom: '12px' }} />
              <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '4px' }}>
                {zipFile ? zipFile.name : 'Código fuente · .zip (máx. 50 MB)'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {zipFile ? `${(zipFile.size / 1024 / 1024).toFixed(2)} MB` : 'Haz clic para seleccionar'}
              </div>
            </label>

            <label style={{
              border: `2px dashed ${imagenes.length > 0 ? '#8b5cf6' : 'var(--border-color)'}`,
              borderRadius: '12px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              display: 'block',
              background: imagenes.length > 0 ? 'rgba(139,92,246,0.05)' : 'transparent',
              transition: 'all 0.2s'
            }}>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={handleImages}
                style={{ display: 'none' }}
              />
              <FontAwesomeIcon icon={faImage} style={{ fontSize: '32px', color: '#8b5cf6', marginBottom: '12px' }} />
              <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '4px' }}>
                {imagenes.length > 0 ? `${imagenes.length} imagen(es) seleccionada(s)` : 'Capturas de pantalla'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Hasta {MAX_IMAGES} imágenes · JPG, PNG, WEBP
              </div>
            </label>
          </div>

          {imagePreviewUrls.length > 0 && (
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
              {imagePreviewUrls.map((previewUrl, index) => (
                <div key={previewUrl} style={{ position: 'relative' }}>
                  <img
                    src={previewUrl}
                    alt={`preview-${index}`}
                    style={{
                      width: '80px',
                      height: '60px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    style={{
                      position: 'absolute',
                      top: '-6px',
                      right: '-6px',
                      background: '#ef4444',
                      border: 'none',
                      borderRadius: '50%',
                      width: '18px',
                      height: '18px',
                      color: 'white',
                      cursor: 'pointer',
                      fontSize: '0.65rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <FontAwesomeIcon icon={faTimes} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {uploading && (
            <div style={{ marginTop: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                <span>Subiendo archivos...</span>
                <span>{progress}%</span>
              </div>
              <div style={{ height: '6px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${progress}%`,
                  background: 'var(--gradient)',
                  borderRadius: '4px',
                  transition: 'width 0.4s ease'
                }} />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '32px' }}>
            <button type="submit" className="btn btn-primary" disabled={uploading} style={{ padding: '14px 32px' }}>
              {uploading
                ? <><FontAwesomeIcon icon={faSpinner} spin /> Subiendo...</>
                : <><FontAwesomeIcon icon={faUpload} /> Publicar Aplicación</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UploadApp;
