import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore,
  faShoppingCart,
  faRocket,
  faExclamationCircle,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = {
  vendedor: { email: 'carlos@nexus.com', target: '/sales' },
  comprador: { email: 'juan@nexus.com', target: '/marketplace' },
} as const;

const DEMO_ERROR_MESSAGE =
  'Error al iniciar sesión en modo demo. Asegúrate de haber poblado la base de datos.';

const DemoMode: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDemoLogin = async (type: 'vendedor' | 'comprador') => {
    setLoading(true);
    setError('');
    try {
      const account = DEMO_ACCOUNTS[type];
      const loggedUser = await login(account.email, '123456');
      if (loggedUser) {
        navigate(account.target);
      } else {
        setError(DEMO_ERROR_MESSAGE);
      }
    } catch {
      setError(DEMO_ERROR_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="container"
      style={{ padding: '4rem 2rem', maxWidth: '800px', margin: '0 auto', textAlign: 'center' }}
    >
      <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
        Modo Demostración <FontAwesomeIcon icon={faRocket} style={{ color: 'var(--primary)' }} />
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '3rem', fontSize: '1.1rem' }}>
        Selecciona un perfil de prueba para explorar la plataforma con datos pre-cargados
        (aplicaciones, ventas y reseñas reales simuladas).
      </p>

      {error && (
        <div
          style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid #ef4444',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            color: '#ef4444',
            fontSize: '0.95rem',
          }}
        >
          <FontAwesomeIcon icon={faExclamationCircle} />
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <div className="glass-card" style={{ flex: '1', minWidth: '300px', padding: '2rem' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(59, 130, 246, 0.1)',
              color: '#3b82f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.5rem',
              fontSize: '1.5rem',
            }}
          >
            <FontAwesomeIcon icon={faStore} />
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
            Vendedor Demo
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '0.9rem' }}>
            Entra como <strong>Carlos Software</strong>. Verás aplicaciones publicadas, un dashboard
            con gráficos de ventas, reseñas recibidas y el flujo para subir nuevas apps con IA.
          </p>
          <button
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => handleDemoLogin('vendedor')}
            disabled={loading}
          >
            {loading ? 'Cargando...' : 'Entrar como Vendedor'}
          </button>
        </div>

        <div className="glass-card" style={{ flex: '1', minWidth: '300px', padding: '2rem' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.5rem',
              fontSize: '1.5rem',
            }}
          >
            <FontAwesomeIcon icon={faShoppingCart} />
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
            Comprador Demo
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '0.9rem' }}>
            Entra como <strong>Juan Comprador</strong>. Explora el Marketplace lleno de
            aplicaciones, realiza compras con Stripe Checkout y revisa tu biblioteca.
          </p>
          <button
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', background: 'var(--success)' }}
            onClick={() => handleDemoLogin('comprador')}
            disabled={loading}
          >
            {loading ? 'Cargando...' : 'Entrar como Comprador'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DemoMode;
