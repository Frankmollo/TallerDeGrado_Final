import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Link, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LoadingState from './components/LoadingState';

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const RecoverPassword = lazy(() => import('./pages/RecoverPassword'));
const Profile = lazy(() => import('./pages/Profile'));
const Marketplace = lazy(() => import('./pages/Marketplace'));
const AppDetail = lazy(() => import('./pages/AppDetail'));
const UploadApp = lazy(() => import('./pages/UploadApp'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const MyPurchases = lazy(() => import('./pages/MyPurchases'));
const SalesDashboard = lazy(() => import('./pages/SalesDashboard'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminApps = lazy(() => import('./pages/admin/AdminApps'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit'));
const About = lazy(() => import('./pages/About'));
const UserGuide = lazy(() => import('./pages/UserGuide'));
const DemoMode = lazy(() => import('./pages/DemoMode'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));
const DeveloperProfile = lazy(() => import('./pages/DeveloperProfile'));

function NotFound() {
  return (
    <div
      className="container"
      style={{
        minHeight: 'calc(100vh - 220px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '120px 20px 60px',
      }}
    >
      <div
        className="glass-card"
        style={{
          maxWidth: '520px',
          width: '100%',
          textAlign: 'center',
          padding: '48px 32px',
        }}
      >
        <h1 style={{ fontSize: '2.25rem', marginBottom: '12px' }}>
          404 — Página no encontrada
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '28px', lineHeight: 1.6 }}>
          La ruta que buscas no existe o fue movida dentro de NexusApp Marketplace.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-primary">
            Volver al inicio
          </Link>
          <Link to="/marketplace" className="btn btn-outline">
            Explorar Marketplace
          </Link>
        </div>
      </div>
    </div>
  );
}

function MainLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  if (isAdminRoute) {
    return (
      <Suspense fallback={<LoadingState variant="page" message="Cargando panel de administración..." />}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="apps" element={<AdminApps />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="audit" element={<AdminAudit />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="app-wrapper">
      <Navbar />
      <main className="main-content">
        <Suspense fallback={<LoadingState variant="page" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/recover-password" element={<RecoverPassword />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/perfil" element={<Profile />} />
            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/app/:id" element={<AppDetail />} />
            <Route path="/upload" element={<UploadApp />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/purchases" element={<MyPurchases />} />
            <Route path="/compras" element={<MyPurchases />} />
            <Route path="/sales" element={<SalesDashboard />} />
            <Route path="/about" element={<About />} />
            <Route path="/user-guide" element={<UserGuide />} />
            <Route path="/demo" element={<DemoMode />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/developer/:id" element={<DeveloperProfile />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

function ScrollToTop() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search, hash]);

  return null;
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <Router>
            <ScrollToTop />
            <MainLayout />
          </Router>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
