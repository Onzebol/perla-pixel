import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { BUILTIN_PALETTES_MAP } from './domain/color';
import { encodeProjectToShareToken } from './domain/project';
import { useEditorStore, usePaletteStore, useProjectsStore, useTracingStore } from './store';

describe('App — editor interactivo, selector de bases y paletas', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    useEditorStore.getState().resetEditor();
    usePaletteStore.getState().resetPalettes();
    useTracingStore.getState().clearImage();
    useProjectsStore.getState().resetProjectsStore();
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
    expect(screen.getByRole('button', { name: /Pegar del portapapeles/i })).toBeInTheDocument();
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
    expect(screen.getByLabelText(/Rotación de la imagen de fondo/i)).toBeInTheDocument();

    // Comprobar rotación rápida (+90°, -1°, volver a 0°) y botón de acercar zoom
    await user.click(screen.getByRole('button', { name: /Girar 90 grados a la derecha/i }));
    expect(useTracingStore.getState().image?.rotationDeg).toBe(90);
    await user.click(screen.getByRole('button', { name: /Enderezar 1 grado a la izquierda/i }));
    expect(useTracingStore.getState().image?.rotationDeg).toBe(89);
    await user.click(screen.getByRole('button', { name: /Enderezar imagen a 0 grados/i }));
    expect(useTracingStore.getState().image?.rotationDeg).toBe(0);

    await user.click(screen.getByRole('button', { name: /Acercar fondo 1 por ciento/i }));
    expect(useTracingStore.getState().image?.scale).toBeCloseTo(1.01, 4);
    await user.click(screen.getByRole('button', { name: /Alejar fondo 1 por ciento/i }));
    expect(useTracingStore.getState().image?.scale).toBeCloseTo(1, 4);

    await user.click(screen.getByRole('button', { name: /Fijar y dibujar/i }));
    expect(useTracingStore.getState().isAdjusting).toBe(false);

    // Reabrir ajuste en cualquier momento sin perder los abalorios ya colocados
    await user.click(screen.getByRole('button', { name: 'Ajustar fondo' }));
    expect(useTracingStore.getState().isAdjusting).toBe(true);
    expect(useEditorStore.getState().beads['4,4']).toBe('05');
  });

  it('genera un enlace compartible y carga automáticamente un diseño al abrir con #p=...', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'heart-small' }, 'clear');
    const [pinA, pinB] = useEditorStore
      .getState()
      .board.pins.slice(0, 2)
      .map((p) => p.id);
    useEditorStore.getState().paintPins([pinA, pinB], '05');

    const { unmount } = render(<App />);

    await user.click(screen.getByRole('button', { name: /Exportar/i }));
    expect(
      screen.getByRole('dialog', { name: /Compartir, exportar e imprimir 1:1/i }),
    ).toBeInTheDocument();

    const shareInput = screen.getByLabelText(
      /Enlace para compartir el diseño/i,
    ) as HTMLInputElement;
    expect(shareInput.value).toContain('#p=1.');
    const generatedHash = new URL(shareInput.value).hash;

    // También verificamos la pestaña de impresión 1:1 con regla de 5 cm
    await user.click(screen.getByRole('tab', { name: /Imprimir 1:1/i }));
    expect(screen.getByText(/Escala física real 1:1/i)).toBeInTheDocument();
    expect(screen.getByText(/regla de calibración de 5 cm/i)).toBeInTheDocument();

    // Simulamos abrir ese mismo enlace en una sesión limpia
    unmount();
    useEditorStore.getState().resetEditor();
    useProjectsStore.getState().resetProjectsStore();
    window.history.replaceState(null, '', `/${generatedHash}`);

    render(<App />);
    expect(useEditorStore.getState().board.id).toBe('heart-small');
    expect(useEditorStore.getState().beads).toEqual({ [pinA]: '05', [pinB]: '05' });
    expect(screen.getByText(/Diseño compartido cargado \(2 cuentas\)/i)).toBeInTheDocument();
  });

  it('guarda un diseño en la galería local y lo recupera automáticamente al recargar', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().paintPins(['3,3', '4,4'], '08');

    const { unmount } = render(<App />);

    await user.click(screen.getByRole('button', { name: /Proyectos/i }));
    expect(
      screen.getByRole('dialog', { name: /Mis diseños y archivos \.perlapixel/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guardar ahora' }));
    expect(await screen.findByText(/Proyecto guardado en tu galería local/i)).toBeInTheDocument();

    // Simulamos recarga del navegador (editor limpio -> recupera desde autosave local)
    unmount();
    useEditorStore.getState().resetEditor();

    render(<App />);
    expect(useEditorStore.getState().board.id).toBe('square-small');
    expect(useEditorStore.getState().beads).toEqual({ '3,3': '08', '4,4': '08' });
  });

  it('pide confirmación antes de sobrescribir un dibujo en curso al abrir un enlace compartido', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().paintPins(['1,1'], '08');

    const token = encodeProjectToShareToken({
      boardConfig: { kind: 'square-small' },
      beadSize: 'maxi',
      palette: BUILTIN_PALETTES_MAP.get('hama-midi')!,
      beads: { '2,2': '05' },
    });
    window.history.replaceState(null, '', `/#p=${token}`);

    render(<App />);
    expect(
      screen.getByRole('alertdialog', { name: /¿Abrir diseño compartido\?/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abrir diseño compartido' }));
    expect(useEditorStore.getState().board.id).toBe('square-small');
    expect(useEditorStore.getState().beadSize).toBe('maxi');
    expect(useEditorStore.getState().beads).toEqual({ '2,2': '05' });
  });

  it('ofrece montaje guiado paso a paso, guías 5×5 con coordenadas y aviso de cuentas sueltas', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    // 2 cuentas juntas rojas + 1 cuenta suelta azul aislada
    useEditorStore.getState().paintPins(['3,3', '4,3'], '05');
    useEditorStore.getState().paintPins(['10,10'], '08');

    render(<App />);

    // Activar guías 5x5 con coordenadas
    await user.click(screen.getByRole('button', { name: 'Guías 5×5' }));
    expect(useEditorStore.getState().showGuides).toBe(true);

    // Chip de cuenta suelta visible y clicable
    const looseBtn = screen.getByRole('button', { name: /1 suelta/i });
    await user.click(looseBtn);
    expect(useEditorStore.getState().highlightDisconnected).toBe(true);
    expect(screen.getByText(/1 cuenta suelta sin vecinas/i)).toBeInTheDocument();

    // Iniciar modo montaje guiado -> empieza en Rojo (2 cuentas) y avanza a Azul al completar
    await user.click(screen.getByRole('button', { name: 'Montar' }));
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBe('05');
    await user.click(screen.getByRole('button', { name: /Hecho y siguiente/i }));
    expect(usePaletteStore.getState().completedAssemblyColorIds).toContain('05');
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBe('08');
  });

  it('permite sustituir un color entero, voltear/rotar diseño, estampar texto pixelado y abrir plantillas', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().paintPins(['1,1', '2,1'], '05'); // Rojo
    useEditorStore.getState().setActiveColor('08'); // Azul

    render(<App />);

    // Sustituir todas las cuentas rojas por azul en 1 clic sin dejar atascado el resaltado del color anterior
    usePaletteStore.getState().setHoveredHighlightColor('05');
    usePaletteStore.getState().setPinnedHighlightColor('05');
    await user.click(screen.getByRole('button', { name: /Sustituir Rojo por Azul/i }));
    expect(useEditorStore.getState().beads).toEqual({ '1,1': '08', '2,1': '08' });
    expect(usePaletteStore.getState().hoveredHighlightColorId).toBeNull();
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBeNull();

    // Estampar texto pixelado
    await user.click(screen.getByRole('button', { name: /Texto pixelado/i }));
    expect(screen.getByRole('dialog', { name: /Escribir texto pixelado/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Colocar en la placa' }));
    expect(Object.keys(useEditorStore.getState().beads).length).toBeGreaterThan(20);

    // Abrir plantilla de ejemplo desde Proyectos
    await user.click(screen.getByRole('button', { name: /Proyectos/i }));
    await user.click(screen.getByRole('tab', { name: /Plantillas de ejemplo/i }));
    const openButtons = screen.getAllByRole('button', { name: 'Abrir plantilla' });
    await user.click(openButtons[0]);
    expect(useProjectsStore.getState().currentProjectName).toBe('Corazón arcoíris');
    expect(Object.keys(useEditorStore.getState().beads).length).toBeGreaterThan(60);
  });

  it('muestra las 8 placas reales marcadas con estrella y permite seleccionar Gato desde Mis placas', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Cuadrada estándar/i }));
    await user.click(screen.getByRole('tab', { name: /★ Mis placas/i }));

    expect(screen.getAllByLabelText('Tu placa real')).toHaveLength(8);

    await user.click(screen.getByRole('button', { name: /Gato/i }));
    await user.click(screen.getByRole('button', { name: 'Aplicar base' }));

    expect(useEditorStore.getState().board.id).toBe('cat');
    expect(useEditorStore.getState().board.pins).toHaveLength(189);
    expect(screen.getByRole('button', { name: /Tu placa real.*Gato/i })).toBeInTheDocument();
  });

  it('permite cambiar el color de fondo de la base y lo guarda en localStorage', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Base oscura' }));
    expect(useEditorStore.getState().boardTheme).toBe('dark');
    expect(window.localStorage.getItem('perla-pixel:board-theme')).toBe('dark');
    expect(screen.queryByRole('button', { name: 'Imagen' })).not.toBeInTheDocument();
  });

  it('permite redimensionar el diseño actual para ahorrar abalorios con vista previa y deshacer', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().changeBoard({ kind: 'square-large' }, 'clear');
    const block: Record<string, string> = {};
    for (let r = 8; r < 20; r++) {
      for (let c = 8; c < 20; c++) {
        block[`${c},${r}`] = '05';
      }
    }
    useEditorStore.getState().loadBeads(block); // 144 cuentas (12x12)

    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Redimensionar diseño' }));
    expect(
      screen.getByRole('dialog', { name: /Redimensionar diseño \(ahorrar abalorios\)/i }),
    ).toBeInTheDocument();

    // Elegir 50 % -> 36 cuentas (ahorro de 108 abalorios)
    await user.click(screen.getByRole('button', { name: '50 %' }));
    expect(screen.getByText(/Ahorras 108 abalorios/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aplicar redimensionado' }));
    expect(Object.keys(useEditorStore.getState().beads)).toHaveLength(36);

    // Reversible con Deshacer
    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().beads)).toHaveLength(144);
  });
});
