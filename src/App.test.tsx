import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { useEditorStore, usePaletteStore, useTracingStore } from './store';

describe('App — editor interactivo, selector de bases y paletas', () => {
  beforeEach(() => {
    useEditorStore.getState().resetEditor();
    usePaletteStore.getState().resetPalettes();
    useTracingStore.getState().clearImage();
  });

  it('muestra la cabecera, herramientas, paleta inicial y lienzo de Perla Pixel', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Perla Pixel' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Cuadrada estándar \(29×29\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lápiz/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/Lienzo interactivo de la base/i)).toBeInTheDocument();
  });

  it('permite abrir el selector de base, ver dimensiones en cm al cambiar cuenta y aplicar una base hexagonal', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Cuadrada estándar \(29×29\)/i }));
    expect(
      screen.getByRole('dialog', { name: /Elegir base y tamaño de cuenta/i }),
    ).toBeInTheDocument();

    // Cambiar tamaño de cuenta a Maxi actualiza las dimensiones en cm (29 * 10mm = 29,0 cm)
    await user.click(screen.getByRole('radio', { name: /Maxi/i }));
    expect(screen.getByText(/29,0 × 29,0 cm/i)).toBeInTheDocument();

    // Cambiar a categoría Hexagonal y elegir Hexágono pequeño (169 pivotes)
    await user.click(screen.getByRole('tab', { name: 'Hexagonal' }));
    await user.click(screen.getByRole('button', { name: /Hexágono pequeño/i }));
    await user.click(screen.getByRole('button', { name: 'Aplicar base' }));

    expect(useEditorStore.getState().board.id).toBe('hex-small');
    expect(useEditorStore.getState().beadSize).toBe('maxi');
    expect(screen.getByRole('button', { name: /Hexágono pequeño/i })).toBeInTheDocument();
  });

  it('pide confirmación propia (sin window.confirm) al cambiar de base con un dibujo en curso y permite adaptarlo', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().paintPins(['6,6'], '05');

    render(<App />);

    await user.click(screen.getByRole('button', { name: /Cuadrada pequeña/i }));
    await user.click(screen.getByRole('button', { name: /Cuadrada estándar/i }));
    await user.click(screen.getByRole('button', { name: 'Aplicar base' }));

    expect(screen.getByText(/Ya tienes 1 cuenta en la placa actual/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Adaptar y centrar dibujo' }));
    expect(useEditorStore.getState().board.id).toBe('square-large');
    expect(Object.keys(useEditorStore.getState().beads)).toHaveLength(1);
  });

  it('permite cambiar de herramienta, modo de vista, símbolos y limpiar la placa con confirmación propia', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().paintPins(['10,10'], '08');

    render(<App />);

    await user.click(screen.getByRole('button', { name: /Planchado/i }));
    expect(useEditorStore.getState().viewMode).toBe('ironed');

    await user.click(screen.getByRole('button', { name: 'Símbolos' }));
    expect(useEditorStore.getState().showSymbols).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Limpiar placa' }));
    expect(
      screen.getByRole('alertdialog', { name: /¿Limpiar toda la placa\?/i }),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Limpiar placa' });
    await user.click(confirmButtons[confirmButtons.length - 1]);
    expect(useEditorStore.getState().beads).toEqual({});
  });

  it('permite activar la herramienta Mover (pan) y usar el menú móvil de opciones de vista', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Mover \(H\)/i }));
    expect(useEditorStore.getState().tool).toBe('pan');

    // Al elegir un color desde la paleta mientras está Mover activo, vuelve cómodamente a Lápiz
    await user.click(screen.getByRole('option', { name: /Azul \(código 08\)/i }));
    expect(useEditorStore.getState().activeColorId).toBe('08');
    expect(useEditorStore.getState().tool).toBe('pencil');

    await user.click(screen.getByRole('button', { name: 'Opciones de vista' }));
    await user.click(screen.getByRole('button', { name: /Mostrar símbolos y códigos/i }));
    expect(useEditorStore.getState().showSymbols).toBe(true);
  });

  it('permite gestionar inventario, cambiar de marca con re-mapeo CIELAB y fijar resaltado en modo montaje', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().paintPins(['5,5', '6,5'], '05'); // Rojo Hama

    render(<App />);

    // Resaltar Rojo en modo montaje desde el contador
    await user.click(screen.getByRole('button', { name: /Resaltar Rojo en el lienzo/i }));
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBe('05');
    expect(screen.getByText(/Modo montaje:/i)).toBeInTheDocument();

    // Abrir gestor de paletas y cambiar a IKEA Pyssla re-mapeando el diseño actual
    await user.click(screen.getByRole('button', { name: /Hama Midi/i }));
    await user.click(screen.getByRole('tab', { name: 'Marcas y paletas' }));

    const pysslaUseButtons = screen.getAllByRole('button', { name: 'Usar' });
    await user.click(pysslaUseButtons[0]); // IKEA Pyssla

    expect(
      screen.getByRole('alertdialog', { name: /Confirmar cambio de paleta/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Re-mapear al color más parecido/i }));

    expect(usePaletteStore.getState().activePaletteId).toBe('ikea-pyssla');
    expect(useEditorStore.getState().beads['5,5']).toBe('PY04');
  });

  it('abre el modal de modo calco, permite cargar imagen de fondo y reajustarla sin perder cuentas', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().paintPins(['4,4'], '05');
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Calco/i }));
    expect(
      screen.getByRole('dialog', { name: /Imagen de fondo para calcar/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/URL de la imagen de calco/i)).toBeInTheDocument();

    // Simulamos carga de una imagen de fondo y verificamos la barra de ajuste -> fijar -> reajustar
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    act(() => {
      useTracingStore.getState().setImage(
        {
          src: 'data:image/png;base64,abc',
          label: 'pokemon.png',
          naturalWidth: 200,
          naturalHeight: 200,
        },
        useEditorStore.getState().board.bounds,
      );
    });

    expect(await screen.findByText(/Ajustando fondo: pokemon\.png/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Fijar y dibujar/i }));
    expect(useTracingStore.getState().isAdjusting).toBe(false);

    // Reabrir ajuste en cualquier momento sin perder los abalorios ya colocados
    await user.click(screen.getByRole('button', { name: 'Ajustar fondo' }));
    expect(useTracingStore.getState().isAdjusting).toBe(true);
    expect(useEditorStore.getState().beads['4,4']).toBe('05');
  });
});
