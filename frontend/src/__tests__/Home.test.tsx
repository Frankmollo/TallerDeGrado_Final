import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Home from '../pages/Home';

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="current-location">{`${location.pathname}${location.search}`}</div>;
};

describe('Home Hero search', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('navigates to /marketplace?q=... when submitting a search query', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/marketplace" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    const searchInput = screen.getByLabelText('Buscar aplicaciones en el marketplace');
    fireEvent.change(searchInput, { target: { value: 'sistema farmacia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Explorar' }));

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/marketplace?q=sistema%20farmacia'
    );
  });
});
