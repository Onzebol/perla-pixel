import { useMemo, useState } from 'react';
import { BASIC_PALETTE, BASIC_PALETTE_MAP } from '../../domain/color';
import { useEditorStore } from '../../store';

export function PaletteDock() {
  const activeColorId = useEditorStore((s) => s.activeColorId);
  const beads = useEditorStore((s) => s.beads);
  const tool = useEditorStore((s) => s.tool);
  const setActiveColor = useEditorStore((s) => s.setActiveColor);
  const setTool = useEditorStore((s) => s.setTool);

  const [mobileCountsOpen, setMobileCountsOpen] = useState(false);

  const activeColor = BASIC_PALETTE_MAP.get(activeColorId) ?? BASIC_PALETTE[0];

  const colorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const colorId of Object.values(beads)) {
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({ color: BASIC_PALETTE_MAP.get(id), count }))
      .filter((entry): entry is { color: NonNullable<typeof entry.color>; count: number } =>
        Boolean(entry.color),
      )
      .sort((a, b) => b.count - a.count);
  }, [beads]);

  const handleSelectColor = (colorId: string) => {
    setActiveColor(colorId);
    if (tool === 'eraser' || tool === 'eyedropper' || tool === 'pan') {
      setTool('pencil');
    }
  };

  return (
    <aside className="palette-dock" aria-label="Paleta de colores">
      <div className="active-color-banner">
        <span
          className="bead-swatch bead-swatch-lg"
          style={{ backgroundColor: activeColor.hex }}
          aria-hidden="true"
        />
        <div className="active-color-meta">
          <strong>{activeColor.name}</strong>
          <span>
            Código {activeColor.code} · Símbolo {activeColor.symbol}
          </span>
        </div>
      </div>

      <div className="palette-section palette-swatches-section">
        <span className="section-label">Paleta clásica</span>
        <div className="swatch-grid" role="listbox" aria-label="Colores disponibles">
          {BASIC_PALETTE.map((color) => {
            const isSelected = color.id === activeColorId;
            return (
              <button
                key={color.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-label={`${color.name} (código ${color.code})`}
                title={`${color.name} · ${color.code}`}
                className={`swatch-btn ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelectColor(color.id)}
              >
                <span className="bead-swatch" style={{ backgroundColor: color.hex }} />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`mobile-counts-trigger ${mobileCountsOpen ? 'is-active' : ''}`}
          aria-expanded={mobileCountsOpen}
          aria-label="Ver recuento de cuentas por color"
          onClick={() => setMobileCountsOpen((v) => !v)}
        >
          {colorCounts.length > 0 ? `${colorCounts.length} col.` : '0 col.'}
        </button>
      </div>

      <div
        className={`palette-section used-colors-section ${mobileCountsOpen ? 'is-mobile-open' : ''}`}
      >
        <div className="used-colors-header">
          <span className="section-label">Cuentas en la placa</span>
          <button
            type="button"
            className="mobile-counts-close"
            aria-label="Cerrar recuento"
            onClick={() => setMobileCountsOpen(false)}
          >
            ✕
          </button>
        </div>
        {colorCounts.length === 0 ? (
          <p className="empty-hint">Toca o arrastra sobre los pivotes para empezar tu diseño.</p>
        ) : (
          <ul className="used-color-list">
            {colorCounts.map(({ color, count }) => (
              <li key={color.id}>
                <button
                  type="button"
                  className="used-color-row"
                  onClick={() => {
                    handleSelectColor(color.id);
                    setMobileCountsOpen(false);
                  }}
                >
                  <span
                    className="bead-swatch bead-swatch-sm"
                    style={{ backgroundColor: color.hex }}
                    aria-hidden="true"
                  />
                  <span className="used-color-name">{color.name}</span>
                  <span className="used-color-count">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="shortcut-hint">
        Clic derecho para borrar · Espacio + arrastrar para mover el lienzo
      </p>
    </aside>
  );
}
