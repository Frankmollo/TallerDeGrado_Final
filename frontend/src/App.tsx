import { BrowserRouter as Router, Routes, Route, useLocation, Link, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import RecoverPassword from './pages/RecoverPassword';
import Profile from './pages/Profile';
import Marketplace from './pages/Marketplace';
import AppDetail from './pages/AppDetail';
import UploadApp from './pages/UploadApp';
import Portfolio from './pages/Portfolio';
import MyPurchases from './pages/MyPurchases';
import SalesDashboard from './pages/SalesDashboard';
import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminApps from './pages/admin/AdminApps';
import AdminReports from './pages/admin/AdminReports';
import AdminUsers from './pages/admin/AdminUsers';
import About from './pages/About';
import UserGuide from './pages/UserGuide';
import DemoMode from './pages/DemoMode';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';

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
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="apps" element={<AdminApps />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    );
  }

  return (
    <div className="app-wrapper">
      <Navbar />
      <main className="main-content">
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
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <MainLayout />
      </Router>
    </AuthProvider>
  );
}

export default App;
