import type { DrawingTool, SymmetryMode } from '../../domain/drawing';
import { useEditorStore } from '../../store';
import {
  BucketIcon,
  CircleIcon,
  EraserIcon,
  EyedropperIcon,
  HandIcon,
  LineIcon,
  MoveDesignIcon,
  PencilIcon,
  RectIcon,
  ResizeDesignIcon,
  SymmetryIcon,
} from './Icons';

const TOOLS: ReadonlyArray<{
  id: DrawingTool;
  label: string;
  shortcut: string;
  Icon: typeof PencilIcon;
}> = [
  { id: 'pencil', label: 'Lápiz', shortcut: 'B', Icon: PencilIcon },
  { id: 'pan', label: 'Mover', shortcut: 'H', Icon: HandIcon },
  { id: 'move-design', label: 'Desplazar', shortcut: 'M', Icon: MoveDesignIcon },
  { id: 'eraser', label: 'Borrador', shortcut: 'E', Icon: EraserIcon },
  { id: 'fill', label: 'Relleno', shortcut: 'G', Icon: BucketIcon },
  { id: 'eyedropper', label: 'Gotero', shortcut: 'I', Icon: EyedropperIcon },
  { id: 'line', label: 'Línea', shortcut: 'L', Icon: LineIcon },
  { id: 'rectangle', label: 'Rectángulo', shortcut: 'R', Icon: RectIcon },
  { id: 'circle', label: 'Círculo', shortcut: 'C', Icon: CircleIcon },
];

const SYMMETRIES: ReadonlyArray<{ id: SymmetryMode; label: string; short: string }> = [
  { id: 'none', label: 'Sin simetría', short: 'Normal' },
  { id: 'horizontal', label: 'Espejo horizontal', short: 'Espejo H' },
  { id: 'vertical', label: 'Espejo vertical', short: 'Espejo V' },
  { id: 'quad', label: 'Simetría en 4 cuadrantes', short: '4 lados' },
];

interface EditorToolbarProps {
  readonly onOpenPixelText: () => void;
  readonly onOpenResizeDesign: () => void;
}

export function EditorToolbar({ onOpenPixelText, onOpenResizeDesign }: EditorToolbarProps) {
  const tool = useEditorStore((s) => s.tool);
  const shapeFilled = useEditorStore((s) => s.shapeFilled);
  const symmetry = useEditorStore((s) => s.symmetry);
  const hasBeads = useEditorStore((s) => Object.keys(s.beads).length > 0);
  const setTool = useEditorStore((s) => s.setTool);
  const setShapeFilled = useEditorStore((s) => s.setShapeFilled);
  const setSymmetry = useEditorStore((s) => s.setSymmetry);
  const nudgeDesign = useEditorStore((s) => s.nudgeDesign);
  const centerDesign = useEditorStore((s) => s.centerDesign);
  const flipDesign = useEditorStore((s) => s.flipDesign);
  const rotateDesign90 = useEditorStore((s) => s.rotateDesign90);

  const isClosedShape = tool === 'rectangle' || tool === 'circle';
  const isMoveDesign = tool === 'move-design';

  return (
    <aside className="tool-rail" aria-label="Herramientas de dibujo">
      <div className="tool-group" role="group" aria-label="Herramientas">
        {TOOLS.map(({ id, label, shortcut, Icon }) => (
          <button
            key={id}
            type="button"
            className={`tool-btn ${tool === id ? 'is-active' : ''}`}
            aria-label={`${label} (${shortcut})`}
            aria-pressed={tool === id}
            title={`${label} (${shortcut})`}
            onClick={() => setTool(id)}
          >
            <Icon className="tool-icon" />
            <span className="tool-label">{label}</span>
          </button>
        ))}
        <button
          type="button"
          className="tool-btn"
          aria-label="Texto pixelado"
          title="Escribir texto pixelado en la placa"
          onClick={onOpenPixelText}
        >
          <span className="tool-text-glyph" aria-hidden="true">
            Aa
          </span>
          <span className="tool-label">Texto</span>
        </button>
        <button
          type="button"
          className="tool-btn"
          aria-label="Redimensionar diseño"
          title={
            hasBeads
              ? 'Redimensionar el diseño actual para ahorrar abalorios o ampliarlo'
              : 'Coloca primero algunas cuentas para poder redimensionar el diseño'
          }
          disabled={!hasBeads}
          onClick={onOpenResizeDesign}
        >
          <ResizeDesignIcon className="tool-icon" />
          <span className="tool-label">Escalar</span>
        </button>
      </div>

      {isMoveDesign && (
        <div
          className="tool-suboption move-design-controls"
          role="group"
          aria-label="Mover diseño completo"
        >
          <div className="nudge-grid">
            <button
              type="button"
              className="mini-toggle"
              aria-label="Mover diseño a la izquierda"
              title="Izquierda (←)"
              disabled={!hasBeads}
              onClick={() => nudgeDesign(-1, 0)}
            >
              ←
            </button>
            <button
              type="button"
              className="mini-toggle"
              aria-label="Mover diseño arriba"
              title="Arriba (↑)"
              disabled={!hasBeads}
              onClick={() => nudgeDesign(0, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="mini-toggle"
              aria-label="Mover diseño abajo"
              title="Abajo (↓)"
              disabled={!hasBeads}
              onClick={() => nudgeDesign(0, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className="mini-toggle"
              aria-label="Mover diseño a la derecha"
              title="Derecha (→)"
              disabled={!hasBeads}
              onClick={() => nudgeDesign(1, 0)}
            >
              →
            </button>
          </div>
          <button
            type="button"
            className="mini-toggle is-active"
            title="Centrar diseño automáticamente en la placa"
            disabled={!hasBeads}
            onClick={centerDesign}
          >
            Centrar
          </button>
          <div className="transform-design-row">
            <button
              type="button"
              className="mini-toggle"
              aria-label="Voltear diseño horizontalmente"
              title="Voltear horizontal (espejo)"
              disabled={!hasBeads}
              onClick={() => flipDesign('horizontal')}
            >
              ⇄
            </button>
            <button
              type="button"
              className="mini-toggle"
              aria-label="Voltear diseño verticalmente"
              title="Voltear vertical"
              disabled={!hasBeads}
              onClick={() => flipDesign('vertical')}
            >
              ⇅
            </button>
            <button
              type="button"
              className="mini-toggle"
              aria-label="Rotar diseño 90 grados"
              title="Rotar diseño 90°"
              disabled={!hasBeads}
              onClick={rotateDesign90}
            >
              ↻90°
            </button>
          </div>
          <button
            type="button"
            className="mini-toggle"
            title="Reducir o ampliar el diseño actual para ahorrar cuentas"
            disabled={!hasBeads}
            onClick={onOpenResizeDesign}
          >
            ⤢ Escalar
          </button>
        </div>
      )}

      {isClosedShape && (
        <div className="tool-suboption" role="group" aria-label="Estilo de forma">
          <button
            type="button"
            className={`mini-toggle ${!shapeFilled ? 'is-active' : ''}`}
            onClick={() => setShapeFilled(false)}
          >
            Contorno
          </button>
          <button
            type="button"
            className={`mini-toggle ${shapeFilled ? 'is-active' : ''}`}
            onClick={() => setShapeFilled(true)}
          >
            Relleno
          </button>
        </div>
      )}

      <div className="tool-divider" role="separator" />

      <div className="tool-group" role="group" aria-label="Simetría en vivo">
        <span className="rail-caption">Simetría</span>
        {SYMMETRIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`tool-btn ${symmetry === item.id ? 'is-active' : ''}`}
            aria-label={item.label}
            aria-pressed={symmetry === item.id}
            title={item.label}
            onClick={() => setSymmetry(item.id)}
          >
            <SymmetryIcon mode={item.id} className="tool-icon" />
            <span className="tool-label">{item.short}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
