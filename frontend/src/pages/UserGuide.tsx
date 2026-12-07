import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookOpen } from '@fortawesome/free-solid-svg-icons';

const headingStyle: React.CSSProperties = {
  color: 'var(--text-primary)',
  borderBottom: '1px solid var(--border-color)',
  paddingBottom: '0.65rem',
  marginBottom: '1rem',
  fontSize: '1.3rem',
};

const bodyTextStyle: React.CSSProperties = {
  lineHeight: '1.7',
  color: 'var(--text-secondary)',
};

const UserGuide: React.FC = () => {
  return (
    <div
      className="container animate-fade-in"
      style={{ padding: '4rem 2rem', maxWidth: '900px', margin: '0 auto', color: 'var(--text-primary)' }}
    >
      <h1 style={{ textAlign: 'center', marginBottom: '3rem', fontSize: '2.4rem', color: 'var(--text-primary)' }}>
        <FontAwesomeIcon icon={faBookOpen} style={{ marginRight: '12px', color: 'var(--primary)' }} />
        Guía de Usuarios (<span className="text-gradient">NexusApp</span>)
      </h1>

      <div className="info-page-card" style={{ marginBottom: '1.75rem' }}>
        <h2 style={headingStyle}>1. ¿Cómo registrarse en la plataforma?</h2>
        <p style={bodyTextStyle}>
          Para comenzar a explorar o vender, necesitas una cuenta. Dirígete a la parte superior
          derecha de la pantalla y haz clic en <strong>Comenzar</strong>. Deberás elegir si
          quieres ser un <strong>Comprador</strong> (para adquirir apps) o un{' '}
          <strong>Vendedor</strong> (para publicar tus propios proyectos). Rellena tus datos y
          estarás listo para comenzar.
        </p>
      </div>

      <div className="info-page-card" style={{ marginBottom: '1.75rem' }}>
        <h2 style={headingStyle}>2. ¿Cómo comprar con Stripe Checkout?</h2>
        <ol style={{ ...bodyTextStyle, paddingLeft: '1.5rem' }}>
          <li style={{ marginBottom: '0.5rem' }}>
            Navega por el catálogo y selecciona la aplicación que deseas.
          </li>
          <li style={{ marginBottom: '0.5rem' }}>
            Haz clic en el botón <strong>&quot;Adquirir Código Fuente&quot;</strong> en la ficha de
            la aplicación.
          </li>
          <li style={{ marginBottom: '0.5rem' }}>
            Serás redirigido a <strong>Stripe Checkout</strong> para completar tu pago de forma
            segura con tarjeta de crédito o débito.
          </li>
          <li style={{ marginBottom: '0.5rem' }}>
            Una vez confirmado el pago, la plataforma verificará automáticamente tu compra mediante
            Stripe y habilitará tu acceso.
          </li>
          <li style={{ marginBottom: '0.5rem' }}>
            ¡Listo! La aplicación quedará disponible para descarga autenticada desde tu sección{' '}
            <strong>Mis Compras</strong>.
          </li>
        </ol>
      </div>

      <div className="info-page-card" style={{ marginBottom: '1.75rem' }}>
        <h2 style={headingStyle}>3. ¿Cómo publicar una Aplicación? (Para Vendedores)</h2>
        <p style={{ ...bodyTextStyle, marginBottom: '1rem' }}>
          Si te registraste como vendedor, ingresa a <strong>Mi Portafolio</strong> (
          <code>/portfolio</code>) y haz clic en <strong>&quot;Subir Nueva App&quot;</strong>.
        </p>
        <ul style={{ ...bodyTextStyle, paddingLeft: '1.5rem' }}>
          <li>Sube un archivo ZIP con el código fuente de tu proyecto (máx. 50MB).</li>
          <li>
            Utiliza las herramientas de Inteligencia Artificial integradas:{' '}
            <strong>Sugerencia de Precio</strong> basada en el mercado, generación automática del{' '}
            <strong>Manual Markdown</strong> y <strong>Auditoría Grado A</strong> para respaldar la
            calidad técnica de tu código.
          </li>
          <li>
            Revisa la información generada, ajusta el precio o la descripción si lo deseas y publica
            tu aplicación en el Marketplace.
          </li>
        </ul>
      </div>

      <div className="info-page-card" style={{ marginBottom: '1.75rem' }}>
        <h2 style={headingStyle}>4. Progressive Web App (PWA)</h2>
        <p style={bodyTextStyle}>
          No necesitas descargar nuestra app de la PlayStore. Al entrar desde tu navegador móvil
          (Chrome o Safari), te aparecerá una opción que dice{' '}
          <strong>&quot;Añadir a la pantalla de inicio&quot;</strong>. Haz clic allí y la
          plataforma se instalará en tu celular como una aplicación nativa, lo que te permitirá
          recibir Notificaciones Push de tus ventas y navegar incluso sin conexión a internet.
        </p>
      </div>
    </div>
  );
};

export default UserGuide;
