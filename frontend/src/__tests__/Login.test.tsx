import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../context/AuthContext';
import Login from '../pages/Login';

const mockLogin = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
  }),
}));

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<div>Destino Admin</div>} />
        <Route path="/portfolio" element={<div>Destino Vendedor</div>} />
        <Route path="/marketplace" element={<div>Destino Comprador</div>} />
      </Routes>
    </MemoryRouter>
  );

const submitCredentials = (correo: string, password: string) => {
  fireEvent.change(screen.getByPlaceholderText('correo@ejemplo.com'), {
    target: { value: correo },
  });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
};

describe('Login role redirection', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('redirects ADMIN to /admin', async () => {
    const admin: User = {
      id: 1,
      nombre: 'Admin',
      correo: 'admin@nexus.com',
      rol: 'ADMIN',
      plan_suscripcion: 'PREMIUM',
      consultas_ia: 0,
    };
    mockLogin.mockResolvedValue(admin);

    renderLogin();
    submitCredentials('admin@nexus.com', '123456');

    await waitFor(() => {
      expect(screen.getByText('Destino Admin')).toBeInTheDocument();
    });
  });

  it('redirects VENDEDOR to /portfolio', async () => {
    const seller: User = {
      id: 2,
      nombre: 'Carlos',
      correo: 'carlos@nexus.com',
      rol: 'VENDEDOR',
      plan_suscripcion: 'PREMIUM',
      consultas_ia: 0,
    };
    mockLogin.mockResolvedValue(seller);

    renderLogin();
    submitCredentials('carlos@nexus.com', '123456');

    await waitFor(() => {
      expect(screen.getByText('Destino Vendedor')).toBeInTheDocument();
    });
  });

  it('redirects COMPRADOR to /marketplace', async () => {
    const buyer: User = {
      id: 3,
      nombre: 'Juan',
      correo: 'juan@nexus.com',
      rol: 'COMPRADOR',
      plan_suscripcion: 'BASICO',
      consultas_ia: 0,
    };
    mockLogin.mockResolvedValue(buyer);

    renderLogin();
    submitCredentials('juan@nexus.com', '123456');

    await waitFor(() => {
      expect(screen.getByText('Destino Comprador')).toBeInTheDocument();
    });
  });

  it('shows error banner when credentials are invalid', async () => {
    mockLogin.mockResolvedValue(null);

    renderLogin();
    submitCredentials('bad@nexus.com', 'wrong');

    await waitFor(() => {
      expect(
        screen.getByText(
          'Correo o contraseña incorrectos. Verifique sus datos o cree una cuenta nueva.'
        )
      ).toBeInTheDocument();
    });
  });
});
