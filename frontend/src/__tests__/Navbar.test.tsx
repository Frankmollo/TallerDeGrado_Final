import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Navbar from '../components/Navbar';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('Navbar mobile drawer and keyboard accessibility', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      user: null,
      logout: vi.fn(),
      notifications: [],
      unreadCount: 0,
      markAsRead: vi.fn(),
      requestPushPermission: vi.fn(),
    });
  });

  it('toggles mobile drawer links and closes on Escape key', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    const toggleButton = screen.getByRole('button', { name: 'Abrir menú' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggleButton);

    const closeButton = screen.getByRole('button', { name: 'Cerrar menú' });
    expect(closeButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText('Iniciar Sesión')).toHaveLength(2);
    expect(screen.getAllByText('Comenzar')).toHaveLength(2);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(screen.getAllByText('Iniciar Sesión')).toHaveLength(1);
  });
});
