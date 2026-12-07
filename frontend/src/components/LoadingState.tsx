type LoadingVariant = 'page' | 'cards' | 'table' | 'detail' | 'dashboard';

interface LoadingStateProps {
  variant?: LoadingVariant;
  message?: string;
}

export default function LoadingState({
  variant = 'page',
  message = 'Cargando...',
}: LoadingStateProps) {
  if (variant === 'table') {
    return (
      <div className="container" style={{ padding: '1rem 0' }} aria-busy="true" aria-label={message}>
        <div className="glass-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="skeleton-box" style={{ height: '28px', width: '35%' }} />
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="skeleton-box" style={{ height: '48px', width: '100%' }} />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className="container" style={{ padding: '1rem 0' }} aria-busy="true" aria-label={message}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="skeleton-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="skeleton-box" style={{ height: '24px', width: '65%' }} />
              <div className="skeleton-box" style={{ height: '16px', width: '100%' }} />
              <div className="skeleton-box" style={{ height: '16px', width: '80%' }} />
              <div className="skeleton-box" style={{ height: '36px', width: '45%', marginTop: '0.5rem' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="container" style={{ padding: '2rem 0' }} aria-busy="true" aria-label={message}>
        <div className="app-detail-grid">
          <div className="glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="skeleton-box" style={{ height: '36px', width: '60%' }} />
            <div className="skeleton-box" style={{ height: '320px', width: '100%' }} />
            <div className="skeleton-box" style={{ height: '20px', width: '90%' }} />
            <div className="skeleton-box" style={{ height: '20px', width: '75%' }} />
          </div>
          <div className="glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', height: 'fit-content' }}>
            <div className="skeleton-box" style={{ height: '40px', width: '50%' }} />
            <div className="skeleton-box" style={{ height: '48px', width: '100%' }} />
            <div className="skeleton-box" style={{ height: '20px', width: '80%' }} />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'dashboard') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} aria-busy="true" aria-label={message}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="glass-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="skeleton-box" style={{ height: '16px', width: '55%' }} />
              <div className="skeleton-box" style={{ height: '34px', width: '40%' }} />
            </div>
          ))}
        </div>
        <div className="admin-charts-grid">
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div className="skeleton-box" style={{ height: '260px', width: '100%' }} />
          </div>
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div className="skeleton-box" style={{ height: '260px', width: '100%' }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="container"
      style={{
        minHeight: '55vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        color: 'var(--text-secondary)',
      }}
      aria-busy="true"
      aria-label={message}
    >
      <div
        className="skeleton-box"
        style={{ width: '48px', height: '48px', borderRadius: '50%' }}
      />
      <span>{message}</span>
    </div>
  );
}
