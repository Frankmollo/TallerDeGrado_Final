import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faEye, faStar, faEnvelope } from '@fortawesome/free-solid-svg-icons';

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
  marginBottom: '1.75rem',
};

const headingStyle: React.CSSProperties = {
  fontSize: '1.5rem',
  color: 'var(--text-primary)',
  borderBottom: '1px solid var(--border-color)',
  paddingBottom: '0.65rem',
  marginBottom: '1rem',
};

const paragraphStyle: React.CSSProperties = {
  fontSize: '1.05rem',
  lineHeight: '1.8',
  color: 'var(--text-secondary)',
};

const About: React.FC = () => {
  return (
    <div className="container animate-fade-in" style={pageStyle}>
      <h1 style={titleStyle}>
        Acerca de <span className="text-gradient">NexusApp</span> U.A.G.R.M.
      </h1>

      <section className="info-page-card" style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faBullseye} style={{ color: '#ef4444', marginRight: '8px' }} />
          Nuestra Misión
        </h2>
        <p style={paragraphStyle}>
          Desarrollar una plataforma digital innovadora, segura y confiable que potencie el
          emprendimiento tecnológico dentro de la{' '}
          <strong>Universidad Autónoma Gabriel René Moreno (U.A.G.R.M.)</strong>. A través del uso
          de tecnología moderna como Machine Learning, arquitecturas web escalables y mecanismos de
          pago automatizados, nos comprometemos a ofrecer un espacio donde estudiantes y docentes
          puedan publicar, descubrir y comercializar aplicaciones académicas de manera transparente
          y eficiente.
        </p>
      </section>

      <section className="info-page-card" style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faEye} style={{ color: '#3b82f6', marginRight: '8px' }} />
          Nuestra Visión
        </h2>
        <p style={paragraphStyle}>
          Ser la plataforma líder de emprendimiento digital académico dentro de la{' '}
          <strong>Universidad Autónoma Gabriel René Moreno (U.A.G.R.M.)</strong> y a futuro, en
          otras instituciones de educación superior del país y la región. Buscamos ser un referente
          en la integración de tecnología, innovación y educación, promoviendo un ecosistema donde
          el talento universitario se transforma en soluciones tecnológicas útiles, seguras y de
          alto valor.
        </p>
      </section>

      <section className="info-page-card" style={sectionStyle}>
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faStar} style={{ color: '#f59e0b', marginRight: '8px' }} />
          Nuestros Valores
        </h2>
        <ul style={{ ...paragraphStyle, paddingLeft: '1.5rem' }}>
          <li style={{ marginBottom: '1rem' }}>
            <strong style={{ color: 'var(--primary)' }}>Compromiso con la Universidad:</strong>{' '}
            Comprendemos las necesidades tecnológicas y académicas de la U.A.G.R.M. y de sus
            distintas facultades, por lo que trabajamos para ofrecer una solución que promueva la
            excelencia educativa, la innovación digital y el emprendimiento estudiantil mediante el
            uso responsable y eficiente de la tecnología.
          </li>
          <li style={{ marginBottom: '1rem' }}>
            <strong style={{ color: 'var(--primary)' }}>Calidad Técnica y Funcional:</strong> Buscamos la
            excelencia en cada componente del sistema, garantizando que NexusApp cumpla con los más
            altos estándares de seguridad, rendimiento, escalabilidad y usabilidad.
          </li>
        </ul>
      </section>

      <section id="contacto" className="info-page-card">
        <h2 style={headingStyle}>
          <FontAwesomeIcon icon={faEnvelope} style={{ color: 'var(--primary)', marginRight: '8px' }} />
          Contacto Institucional U.A.G.R.M.
        </h2>
        <p style={paragraphStyle}>
          Facultad de Ingeniería en Ciencias de la Computación y Telecomunicaciones (F.I.C.C.T.) —
          Santa Cruz de la Sierra, Bolivia. Para consultas académicas, soporte de publicaciones o
          reportes de seguridad escribe a{' '}
          <strong style={{ color: 'var(--primary)' }}>soporte@nexusapp-uagrm.edu.bo</strong>.
        </p>
      </section>
    </div>
  );
};

export default About;
