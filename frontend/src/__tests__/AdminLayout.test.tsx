import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../context/AuthContext';
import AdminLayout from '../pages/admin/AdminLayout';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const renderAdminRoute = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/login" element={<div>Pantalla Login</div>} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<div>Panel Interno Admin</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe('AdminLayout guard', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it('redirects unauthenticated visitors to /login', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      logout: vi.fn(),
    });

    renderAdminRoute();
    expect(screen.getByText('Pantalla Login')).toBeInTheDocument();
  });

  it('redirects non-admin users to /login', () => {
    const buyer: User = {
      id: 4,
      nombre: 'Juan Perez',
      correo: 'juan@nexus.com',
      rol: 'COMPRADOR',
      plan_suscripcion: 'BASICO',
      consultas_ia: 0,
    };
    mockUseAuth.mockReturnValue({
      user: buyer,
      logout: vi.fn(),
    });

    renderAdminRoute();
    expect(screen.getByText('Pantalla Login')).toBeInTheDocument();
  });

  it('renders admin outlet and initials avatar for ADMIN users', () => {
    const admin: User = {
      id: 1,
      nombre: 'Admin Nexus',
      correo: 'admin@nexus.com',
      rol: 'ADMIN',
      plan_suscripcion: 'PREMIUM',
      consultas_ia: 0,
    };
    mockUseAuth.mockReturnValue({
      user: admin,
      logout: vi.fn(),
    });

    renderAdminRoute();
    expect(screen.getByText('Panel Interno Admin')).toBeInTheDocument();
    expect(screen.getByText('Bitácora de Auditoría')).toBeInTheDocument();
    expect(screen.getByLabelText('Avatar de Admin Nexus')).toHaveTextContent('AN');
  });
});
