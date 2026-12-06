import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore,
  faArrowLeft,
  faCheckCircle,
  faEnvelope,
  faKey,
  faLock,
  faSpinner,
  faEye,
  faEyeSlash,
} from '@fortawesome/free-solid-svg-icons';
import { API_URL } from '../config/api';

type Step = 'email' | 'code' | 'done';

const inputIconStyle: React.CSSProperties = {
  position: 'absolute',
  left: '16px',
  top: '50%',
  transform: 'translateY(-50%)',
  color: 'var(--text-secondary)',
};

const errorBoxStyle: React.CSSProperties = {
  background: 'rgba(239,68,68,0.1)',
  border: '1px solid #ef4444',
  borderRadius: '8px',
  padding: '12px 16px',
  marginBottom: '20px',
  color: '#ef4444',
  fontSize: '0.9rem',
};

const RecoverPassword: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('email');

  const [correo, setCorreo] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const [token, setToken] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError('');
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.codigo_recuperacion) {
          setToken(data.codigo_recuperacion);
        }
        setStep('code');
      } else {
        setSendError(data.detail || 'Error al enviar el código');
      }
    } catch {
      setSendError('No se pudo conectar con el servidor');
    } finally {
      setSending(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (newPass.length < 6) {
      setResetError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPass !== confirmPass) {
      setResetError('Las contraseñas no coinciden');
      return;
    }

    setResetting(true);
    try {
      const res = await fetch(`${API_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, nueva_password: newPass }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStep('done');
      } else {
        setResetError(data.detail || 'Código inválido o expirado');
      }
    } catch {
      setResetError('No se pudo conectar con el servidor');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="bg-glow"></div>

      <div className="auth-card glass-card animate-fade-in">
        <div className="auth-header">
          <Link to="/" className="brand" style={{ justifyContent: 'center', marginBottom: '24px' }}>
            <FontAwesomeIcon icon={faStore} className="brand-icon" style={{ fontSize: '32px' }} />
          </Link>

          {step === 'email' && (
            <>
              <h1>Recuperar contraseña</h1>
              <p>Ingresa tu correo y te enviaremos un código de recuperación.</p>
            </>
          )}

          {step === 'code' && (
            <>
              <h1>Ingresa el código</h1>
              <p>
                Enviamos un código de 6 dígitos a <strong>{correo}</strong>. Ingrésalo junto con tu
                nueva contraseña.
              </p>
            </>
          )}

          {step === 'done' && (
            <>
              <FontAwesomeIcon
                icon={faCheckCircle}
                style={{
                  fontSize: '52px',
                  color: 'var(--success)',
                  margin: '0 auto 16px',
                  display: 'block',
                }}
              />
              <h1>¡Contraseña actualizada!</h1>
              <p>Ya puedes iniciar sesión con tu nueva contraseña.</p>
            </>
          )}
        </div>

        {step === 'email' && (
          <form onSubmit={handleRequestCode}>
            {sendError && <div style={errorBoxStyle}>{sendError}</div>}
            <div className="form-group">
              <label className="form-label">Correo electrónico</label>
              <div style={{ position: 'relative' }}>
                <FontAwesomeIcon icon={faEnvelope} style={inputIconStyle} />
                <input
                  id="recover-email"
                  type="email"
                  className="form-control"
                  required
                  placeholder="correo@ejemplo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  style={{ paddingLeft: '44px' }}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending}
              style={{ width: '100%', padding: '14px', marginBottom: '16px' }}
            >
              {sending ? (
                <>
                  <FontAwesomeIcon icon={faSpinner} spin /> Enviando...
                </>
              ) : (
                <>
                  <FontAwesomeIcon icon={faEnvelope} /> Enviar código
                </>
              )}
            </button>

            <Link to="/login" className="btn btn-outline" style={{ width: '100%', padding: '14px' }}>
              <FontAwesomeIcon icon={faArrowLeft} /> Volver al inicio de sesión
            </Link>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={handleReset}>
            {resetError && <div style={errorBoxStyle}>{resetError}</div>}

            <div className="form-group">
              <label className="form-label">Código de recuperación (6 dígitos)</label>
              <div style={{ position: 'relative' }}>
                <FontAwesomeIcon icon={faKey} style={inputIconStyle} />
                <input
                  id="recovery-token"
                  type="text"
                  className="form-control"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  placeholder="123456"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  style={{
                    paddingLeft: '44px',
                    letterSpacing: '0.3em',
                    textAlign: 'center',
                    fontSize: '1.2rem',
                  }}
                />
              </div>
              <p style={{ marginTop: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Nota: Modo demo. El código se completó automáticamente. En producción llegaría al
                correo.
              </p>
            </div>

            <div className="form-group">
              <label className="form-label">Nueva contraseña</label>
              <div style={{ position: 'relative' }}>
                <FontAwesomeIcon icon={faLock} style={inputIconStyle} />
                <input
                  id="new-password"
                  type={showPass ? 'text' : 'password'}
                  className="form-control"
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  style={{ paddingLeft: '44px', paddingRight: '44px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '14px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <FontAwesomeIcon icon={showPass ? faEyeSlash : faEye} />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Confirmar nueva contraseña</label>
              <div style={{ position: 'relative' }}>
                <FontAwesomeIcon icon={faLock} style={inputIconStyle} />
                <input
                  id="confirm-password"
                  type={showPass ? 'text' : 'password'}
                  className="form-control"
                  required
                  placeholder="Repite la contraseña"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  style={{ paddingLeft: '44px' }}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={resetting}
              style={{ width: '100%', padding: '14px', marginBottom: '16px' }}
            >
              {resetting ? (
                <>
                  <FontAwesomeIcon icon={faSpinner} spin /> Actualizando...
                </>
              ) : (
                <>
                  <FontAwesomeIcon icon={faLock} /> Cambiar contraseña
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setStep('email')}
              className="btn btn-outline"
              style={{ width: '100%', padding: '14px' }}
            >
              <FontAwesomeIcon icon={faArrowLeft} /> Usar otro correo
            </button>
          </form>
        )}

        {step === 'done' && (
          <div style={{ textAlign: 'center' }}>
            <button
              onClick={() => navigate('/login')}
              className="btn btn-primary"
              style={{ width: '100%', padding: '14px' }}
            >
              Ir al inicio de sesión
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default RecoverPassword;
