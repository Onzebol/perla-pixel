import { beforeEach, describe, expect, it } from 'vitest';
import { HAMA_MIDI_COLORS, INVENTORY_PRESETS } from '../domain/color';
import {
  getActivePalette,
  getAvailableColorIdSet,
  getEffectiveHighlightColorId,
  usePaletteStore,
} from './paletteStore';

describe('store/paletteStore', () => {
  beforeEach(() => {
    usePaletteStore.getState().resetPalettes();
  });

  it('arranca con Hama Midi y el inventario por defecto del maletín de 19 colores', () => {
    const state = usePaletteStore.getState();
    const active = getActivePalette(state);
    expect(active.id).toBe('hama-midi');
    expect(active.colors).toHaveLength(HAMA_MIDI_COLORS.length);

    const available = getAvailableColorIdSet(state, active);
    expect(available.size).toBe(19);
    expect(available.has('05')).toBe(true); // Rojo
    expect(available.has('83')).toBe(true); // Azul marino
    expect(available.has('70')).toBe(true); // Gris claro
    expect(state.onlyAvailableFilter).toBe(true);
  });

  it('permite activar/desactivar colores individuales y aplicar presets de inventario', () => {
    const store = usePaletteStore.getState();
    store.toggleColorAvailable('hama-midi', '05');
    expect(
      getAvailableColorIdSet(
        usePaletteStore.getState(),
        getActivePalette(usePaletteStore.getState()),
      ).has('05'),
    ).toBe(false);

    const basic10 = INVENTORY_PRESETS.find((p) => p.id === 'hama-basic-10')!;
    store.applyInventoryPreset('hama-midi', basic10.colorIds);
    expect(
      getAvailableColorIdSet(
        usePaletteStore.getState(),
        getActivePalette(usePaletteStore.getState()),
      ).size,
    ).toBe(10);

    store.enableAllColors('hama-midi');
    expect(
      getAvailableColorIdSet(
        usePaletteStore.getState(),
        getActivePalette(usePaletteStore.getState()),
      ).size,
    ).toBe(HAMA_MIDI_COLORS.length);
  });

  it('crea, actualiza y elimina paletas personalizadas', () => {
    const created = usePaletteStore.getState().createCustomPalette('Mi arcoíris', [
      { id: 'C1', code: 'C1', name: 'Coral', hex: '#FF5A5F', symbol: 'C', finish: 'solid' },
      { id: 'C2', code: 'C2', name: 'Turquesa', hex: '#00A699', symbol: 'T', finish: 'solid' },
    ]);

    expect(usePaletteStore.getState().customPalettes).toHaveLength(1);
    usePaletteStore.getState().setActivePalette(created.id);
    expect(getActivePalette(usePaletteStore.getState()).name).toBe('Mi arcoíris');

    usePaletteStore.getState().updateCustomPalette(created.id, 'Arcoíris v2', created.colors);
    expect(getActivePalette(usePaletteStore.getState()).name).toBe('Arcoíris v2');

    usePaletteStore.getState().deleteCustomPalette(created.id);
    expect(usePaletteStore.getState().customPalettes).toHaveLength(0);
    expect(usePaletteStore.getState().activePaletteId).toBe('hama-midi');
  });

  it('gestiona el modo montaje (resaltado por hover y fijado)', () => {
    const store = usePaletteStore.getState();
    expect(getEffectiveHighlightColorId(usePaletteStore.getState())).toBeNull();

    store.togglePinnedHighlightColor('05');
    expect(getEffectiveHighlightColorId(usePaletteStore.getState())).toBe('05');

    // Hover temporal prevalece sobre el fijado y al salir vuelve al fijado
    store.setHoveredHighlightColor('08');
    expect(getEffectiveHighlightColorId(usePaletteStore.getState())).toBe('08');

    store.setHoveredHighlightColor(null);
    expect(getEffectiveHighlightColorId(usePaletteStore.getState())).toBe('05');

    // Volver a pulsar el fijado lo quita
    store.togglePinnedHighlightColor('05');
    expect(getEffectiveHighlightColorId(usePaletteStore.getState())).toBeNull();
  });

  it('permite llevar el checklist paso a paso en modo montaje y avanzar al siguiente color pendiente', () => {
    const store = usePaletteStore.getState();
    const order = ['05', '08', '03'];

    store.setPinnedHighlightColor('05');
    const next1 = store.completeAndAdvanceAssembly('05', order);
    expect(next1).toBe('08');
    expect(usePaletteStore.getState().completedAssemblyColorIds).toEqual(['05']);
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBe('08');

    // Marcar manualmente '03' como hecho hace que al completar '08' termine todo el montaje
    usePaletteStore.getState().toggleAssemblyColorCompleted('03');
    const next2 = usePaletteStore.getState().completeAndAdvanceAssembly('08', order);
    expect(next2).toBeNull();
    expect(usePaletteStore.getState().completedAssemblyColorIds).toHaveLength(3);
    expect(usePaletteStore.getState().pinnedHighlightColorId).toBeNull();

    usePaletteStore.getState().resetAssemblyProgress();
    expect(usePaletteStore.getState().completedAssemblyColorIds).toEqual([]);
  });
});
