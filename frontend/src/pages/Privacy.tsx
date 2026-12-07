import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShieldHalved, faUserLock, faDatabase, faMicrochip } from '@fortawesome/free-solid-svg-icons';

const pageStyle: React.CSSProperties = {
  padding: '4rem 2rem',
  maxWidth: '860px',
  margin: '0 auto',
  color: 'var(--text-primary)',
};

const titleStyle: React.CSSProperties = {
  textAlign: 'center',
  marginBottom: '3rem',
  fontSize: '2.4rem',
  color: 'var(--text-primary)',
};

const sectionStyle: React.CSSProperties = {
  marginBottom: '2.5rem',
};

const headingStyle: React.CSSProperties = {
  fontSize: '1.5rem',
  color: 'var(--text-primary)',
  borderBottom: '1px solid var(--border-color)',
  paddingBottom: '0.6rem',
  marginBottom: '1rem',
};

const paragraphStyle: React.CSSProperties = {
  fontSize: '1.05rem',
  lineHeight: '1.8',
  color: 'var(--text-secondary)',
};

const Privacy: React.FC = () => {
  return (
    <div className="container" style={pageStyle}>
      <h1 style={titleStyle}>Políticas de Privacidad y Seguridad</h1>

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faShieldHalved} style={{ color: '#059669', marginRight: '8px' }} />
          1. Políticas de Calidad
        </h2>
        <p style={paragraphStyle}>
          En <strong>NexusApp U.A.G.R.M.</strong> estamos comprometidos con la calidad del software.
          Implementamos un riguroso Plan de Aseguramiento de Calidad (SQAP) que evalúa
          automáticamente el código fuente subido mediante algoritmos de Inteligencia Artificial
          (LLMs). Las aplicaciones que demuestran arquitectura sólida, seguridad y buenas prácticas
          reciben el <strong>Sello Grado A</strong>, destacándose en nuestra plataforma.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faUserLock} style={{ color: '#3b82f6', marginRight: '8px' }} />
          2. Privacidad de la Información
        </h2>
        <p style={paragraphStyle}>
          Tus datos personales (nombre, correo electrónico, credenciales institucionales) son
          almacenados utilizando algoritmos de encriptación seguros. NexusApp no venderá, alquilará
          ni compartirá tu información personal con terceros para fines publicitarios.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faDatabase} style={{ color: '#ef4444', marginRight: '8px' }} />
          3. Tratamiento del Código Fuente
        </h2>
        <p style={{ ...paragraphStyle, marginBottom: '1rem' }}>
          Entendemos que el código fuente subido a la plataforma (archivos ZIP) es el activo más
          valioso de los vendedores.
        </p>
        <ul style={{ ...paragraphStyle, paddingLeft: '1.5rem' }}>
          <li>
            El código se almacena en repositorios seguros protegidos. Solo los usuarios que han
            completado el pago tienen acceso de descarga al archivo original.
          </li>
          <li>
            Los extractos de código son analizados vectorialmente (ChromaDB) de forma aislada e
            indexada únicamente para mejorar la Búsqueda Semántica de la plataforma, sin exponer el
            núcleo del algoritmo públicamente.
          </li>
        </ul>
      </section>

      <section>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faMicrochip} style={{ color: '#8b5cf6', marginRight: '8px' }} />
          4. Privacidad e Inteligencia Artificial
        </h2>
        <p style={paragraphStyle}>
          Las interacciones que realizas con el Asistente de IA (búsquedas por voz, recomendaciones
          o el Chatbot RAG) se procesan temporalmente para brindarte respuestas exactas. Los
          modelos lingüísticos no retienen tu historial de chat para entrenar redes neuronales
          globales, garantizando que tus dudas o ideas de emprendimiento queden confidenciales en
          el servidor local.
        </p>
      </section>
    </div>
  );
};

export default Privacy;
