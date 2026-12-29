import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './editorStore';

describe('store/editorStore', () => {
  beforeEach(() => {
    useEditorStore.getState().resetEditor();
  });

  it('agrupa un trazo completo (beginStroke -> paintPins -> endStroke) en un único paso de historial', () => {
    const store = useEditorStore.getState();
    store.beginStroke();
    store.paintPins(['0,0'], '05');
    store.paintPins(['1,0', '2,0'], '05');
    store.endStroke();

    expect(useEditorStore.getState().beads).toEqual({
      '0,0': '05',
      '1,0': '05',
      '2,0': '05',
    });
    expect(useEditorStore.getState().past).toHaveLength(1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().beads).toEqual({});
    expect(useEditorStore.getState().future).toHaveLength(1);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().beads).toEqual({
      '0,0': '05',
      '1,0': '05',
      '2,0': '05',
    });
  });

  it('no añade pasos vacíos al historial cuando un trazo no cambia nada', () => {
    const store = useEditorStore.getState();
    store.beginStroke();
    store.paintPins(['0,0'], null); // ya estaba vacío
    store.endStroke();
    expect(useEditorStore.getState().past).toHaveLength(0);
  });

  it('permite cancelar un trazo en curso sin dejar cuentas ni ensuciar el historial (gesto pinch móvil)', () => {
    const store = useEditorStore.getState();
    store.paintPins(['2,2'], '08');
    expect(useEditorStore.getState().past).toHaveLength(1);

    store.beginStroke();
    store.paintPins(['0,0'], '05');
    expect(useEditorStore.getState().beads['0,0']).toBe('05');

    store.cancelStroke();
    expect(useEditorStore.getState().beads).toEqual({ '2,2': '08' });
    expect(useEditorStore.getState().past).toHaveLength(1);
  });

  it('aplica simetría al pintar, rellenar y dibujar formas', () => {
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().setSymmetry('horizontal');
    useEditorStore.getState().paintPins(['1,1'], '08');

    expect(useEditorStore.getState().beads).toEqual({
      '1,1': '08',
      '12,1': '08',
    });

    useEditorStore.getState().setActiveColor('03');
    useEditorStore.getState().applyShape('2,2', '2,4', 'line');
    expect(useEditorStore.getState().beads['2,3']).toBe('03');
    expect(useEditorStore.getState().beads['11,3']).toBe('03');
  });

  it('permite usar cuentagotas, borrador y limpiar placa con deshacer', () => {
    useEditorStore.getState().paintPins(['5,5'], '10');
    expect(useEditorStore.getState().pickColor('5,5')).toBe(true);
    expect(useEditorStore.getState().activeColorId).toBe('10');
    expect(useEditorStore.getState().pickColor('0,0')).toBe(false);

    useEditorStore.getState().clearBoard();
    expect(useEditorStore.getState().beads).toEqual({});

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().beads).toEqual({ '5,5': '10' });
  });

  it('soporta cubo de relleno en un solo paso deshacible', () => {
    useEditorStore.getState().changeBoard({ kind: 'square-custom', width: 5, height: 5 }, 'clear');
    useEditorStore.getState().setActiveColor('05');
    useEditorStore.getState().applyFill('2,2');

    expect(Object.keys(useEditorStore.getState().beads)).toHaveLength(25);
    expect(useEditorStore.getState().past).toHaveLength(1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().beads).toEqual({});
  });

  it('cambia de placa en modo limpiar o adaptar', () => {
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().paintPins(['6,6'], '05');

    useEditorStore.getState().changeBoard({ kind: 'square-large' }, 'adapt');
    expect(useEditorStore.getState().board.id).toBe('square-large');
    expect(Object.keys(useEditorStore.getState().beads)).toHaveLength(1);
    expect(useEditorStore.getState().beads['14,14']).toBe('05');

    useEditorStore.getState().changeBoard({ kind: 'hex-small' }, 'clear');
    expect(useEditorStore.getState().board.id).toBe('hex-small');
    expect(useEditorStore.getState().beads).toEqual({});
  });

  it('carga un patrón completo con loadBeads permitiendo deshacer y rehacer', () => {
    useEditorStore.getState().paintPins(['1,1'], '05');
    useEditorStore.getState().loadBeads({ '3,3': '08', '4,4': '10' });

    expect(useEditorStore.getState().beads).toEqual({ '3,3': '08', '4,4': '10' });
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().beads).toEqual({ '1,1': '05' });
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().beads).toEqual({ '3,3': '08', '4,4': '10' });
  });

  it('desplaza y centra el diseño completo registrando pasos deshacibles', () => {
    useEditorStore.getState().changeBoard({ kind: 'square-small' }, 'clear');
    useEditorStore.getState().paintPins(['0,0', '1,0'], '05');

    useEditorStore.getState().nudgeDesign(2, 1);
    expect(useEditorStore.getState().beads).toEqual({ '2,1': '05', '3,1': '05' });

    useEditorStore.getState().centerDesign();
    expect(useEditorStore.getState().beads).toEqual({ '6,7': '05', '7,7': '05' });

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().beads).toEqual({ '2,1': '05', '3,1': '05' });
  });
});
