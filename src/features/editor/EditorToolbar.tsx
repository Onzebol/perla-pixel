import type { DrawingTool, SymmetryMode } from '../../domain/drawing';
import { useEditorStore } from '../../store';
import {
  BucketIcon,
  CircleIcon,
  EraserIcon,
  EyedropperIcon,
  LineIcon,
  PencilIcon,
  RectIcon,
  SymmetryIcon,
} from './Icons';

const TOOLS: ReadonlyArray<{
  id: DrawingTool;
  label: string;
  shortcut: string;
  Icon: typeof PencilIcon;
}> = [
  { id: 'pencil', label: 'Lápiz', shortcut: 'B', Icon: PencilIcon },
  { id: 'eraser', label: 'Borrador', shortcut: 'E', Icon: EraserIcon },
  { id: 'fill', label: 'Cubo de relleno', shortcut: 'G', Icon: BucketIcon },
  { id: 'eyedropper', label: 'Cuentagotas', shortcut: 'I', Icon: EyedropperIcon },
  { id: 'line', label: 'Línea', shortcut: 'L', Icon: LineIcon },
  { id: 'rectangle', label: 'Rectángulo', shortcut: 'R', Icon: RectIcon },
  { id: 'circle', label: 'Círculo', shortcut: 'C', Icon: CircleIcon },
];

const SYMMETRIES: ReadonlyArray<{ id: SymmetryMode; label: string }> = [
  { id: 'none', label: 'Sin simetría' },
  { id: 'horizontal', label: 'Espejo horizontal' },
  { id: 'vertical', label: 'Espejo vertical' },
  { id: 'quad', label: 'Simetría en 4 cuadrantes' },
];

export function EditorToolbar() {
  const tool = useEditorStore((s) => s.tool);
  const shapeFilled = useEditorStore((s) => s.shapeFilled);
  const symmetry = useEditorStore((s) => s.symmetry);
  const setTool = useEditorStore((s) => s.setTool);
  const setShapeFilled = useEditorStore((s) => s.setShapeFilled);
  const setSymmetry = useEditorStore((s) => s.setSymmetry);

  const isClosedShape = tool === 'rectangle' || tool === 'circle';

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
      </div>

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
            <span className="tool-label">
              {item.id === 'none'
                ? 'Normal'
                : item.id === 'horizontal'
                  ? 'Espejo H'
                  : item.id === 'vertical'
                    ? 'Espejo V'
                    : '4 lados'}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
