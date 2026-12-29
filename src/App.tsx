import { useEffect, useState } from 'react';
import './App.css';
import type { DrawingTool } from './domain/drawing';
import { BoardPickerModal } from './features/board-picker';
import { BoardCanvas, ConfirmDialog, EditorToolbar, PaletteDock, TopBar } from './features/editor';
import { ImageImportModal } from './features/image-import';
import { PaletteManagerModal } from './features/palette';
import { PwaUpdateToast } from './features/pwa';
import { useEditorStore } from './store';

const TOOL_SHORTCUTS: Record<string, DrawingTool> = {
  b: 'pencil',
  h: 'pan',
  e: 'eraser',
  g: 'fill',
  i: 'eyedropper',
  l: 'line',
  r: 'rectangle',
  c: 'circle',
};

export function App() {
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [imageImportOpen, setImageImportOpen] = useState(false);
  const [paletteManagerTab, setPaletteManagerTab] = useState<
    'brands' | 'inventory' | 'custom' | null
  >(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const clearBoard = useEditorStore((s) => s.clearBoard);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useEditorStore.getState().redo();
        } else {
          useEditorStore.getState().undo();
        }
        return;
      }

      if (mod && key === 'y') {
        e.preventDefault();
        useEditorStore.getState().redo();
        return;
      }

      if (
        !mod &&
        !e.altKey &&
        !boardPickerOpen &&
        !imageImportOpen &&
        !clearConfirmOpen &&
        !paletteManagerTab
      ) {
        const nextTool = TOOL_SHORTCUTS[key];
        if (nextTool) {
          e.preventDefault();
          useEditorStore.getState().setTool(nextTool);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [boardPickerOpen, clearConfirmOpen, imageImportOpen, paletteManagerTab]);

  return (
    <div className="app-workbench">
      <TopBar
        onOpenBoardPicker={() => setBoardPickerOpen(true)}
        onOpenImageImport={() => setImageImportOpen(true)}
        onRequestClear={() => setClearConfirmOpen(true)}
      />

      <main className="editor-workspace">
        <EditorToolbar />
        <BoardCanvas />
        <PaletteDock onOpenPaletteManager={(tab = 'inventory') => setPaletteManagerTab(tab)} />
      </main>

      <BoardPickerModal open={boardPickerOpen} onClose={() => setBoardPickerOpen(false)} />

      <ImageImportModal open={imageImportOpen} onClose={() => setImageImportOpen(false)} />

      <PaletteManagerModal
        open={paletteManagerTab !== null}
        initialTab={paletteManagerTab ?? 'inventory'}
        onClose={() => setPaletteManagerTab(null)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="¿Limpiar toda la placa?"
        message="Se quitarán todas las cuentas del diseño actual. Podrás recuperarlo con Deshacer si cambias de idea."
        onClose={() => setClearConfirmOpen(false)}
        actions={[
          {
            label: 'Cancelar',
            variant: 'secondary',
            onClick: () => setClearConfirmOpen(false),
          },
          {
            label: 'Limpiar placa',
            variant: 'danger',
            onClick: () => {
              clearBoard();
              setClearConfirmOpen(false);
            },
          },
        ]}
      />

      <PwaUpdateToast />
    </div>
  );
}
