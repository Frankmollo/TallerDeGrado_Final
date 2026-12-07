import React from 'react';
import { Link } from 'react-router-dom';
import './Footer.css';

const Footer: React.FC = () => {
  return (
    <footer className="footer-container">
      <div className="footer-content">
        <div className="footer-column">
          <h3 className="footer-title">Marketplace</h3>
          <ul className="footer-links">
            <li><Link to="/marketplace">Todas las Apps</Link></li>
            <li><Link to="/marketplace?sort=top">Mejor Valoradas</Link></li>
            <li><Link to="/marketplace?category=web">Aplicaciones Web</Link></li>
            <li><Link to="/marketplace?category=inteligencia">Inteligencia Artificial</Link></li>
          </ul>
        </div>

        <div className="footer-column">
          <h3 className="footer-title">Recursos</h3>
          <ul className="footer-links">
            <li><Link to="/user-guide">Guía de Usuario</Link></li>
            <li><Link to="/demo">Cuenta Demo</Link></li>
            <li><Link to="/marketplace?grado_a=true">Apps Grado A</Link></li>
            <li><Link to="/register">Publicar mi App</Link></li>
          </ul>
        </div>

        <div className="footer-column">
          <h3 className="footer-title">Plataforma</h3>
          <ul className="footer-links">
            <li><Link to="/about">Acerca de NexusApp</Link></li>
            <li><Link to="/terms">Términos y Condiciones</Link></li>
            <li><Link to="/privacy">Política de Privacidad</Link></li>
            <li><Link to="/about#contacto">Contacto U.A.G.R.M.</Link></li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <p>&copy; {new Date().getFullYear()} NexusApp Marketplace U.A.G.R.M. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
};

export default Footer;
