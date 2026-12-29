import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('muestra el título de Perla Pixel y las fases iniciales', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Perla Pixel' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hoja de ruta' })).toBeInTheDocument();
  });
});
