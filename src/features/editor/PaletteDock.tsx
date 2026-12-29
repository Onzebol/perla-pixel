import { useMemo, useState } from 'react';
import { BEAD_FINISH_LABELS } from '../../domain/color';
import {
  getActiveColorMap,
  getActivePalette,
  getAvailableColorIdSet,
  useEditorStore,
  usePaletteStore,
} from '../../store';

interface PaletteDockProps {
  readonly onOpenPaletteManager: (tab?: 'brands' | 'inventory' | 'custom') => void;
}

type CountSortMode = 'count' | 'code';

export function PaletteDock({ onOpenPaletteManager }: PaletteDockProps) {
  const board = useEditorStore((s) => s.board);
  const activeColorId = useEditorStore((s) => s.activeColorId);
  const beads = useEditorStore((s) => s.beads);
  const tool = useEditorStore((s) => s.tool);
  const setActiveColor = useEditorStore((s) => s.setActiveColor);
  const setTool = useEditorStore((s) => s.setTool);
  const replaceColor = useEditorStore((s) => s.replaceColor);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const availableColorsByPalette = usePaletteStore((s) => s.availableColorsByPalette);
  const onlyAvailableFilter = usePaletteStore((s) => s.onlyAvailableFilter);
  const pinnedHighlightColorId = usePaletteStore((s) => s.pinnedHighlightColorId);
  const completedAssemblyColorIds = usePaletteStore((s) => s.completedAssemblyColorIds);

  const setOnlyAvailableFilter = usePaletteStore((s) => s.setOnlyAvailableFilter);
  const setHoveredHighlightColor = usePaletteStore((s) => s.setHoveredHighlightColor);
  const setPinnedHighlightColor = usePaletteStore((s) => s.setPinnedHighlightColor);
  const togglePinnedHighlightColor = usePaletteStore((s) => s.togglePinnedHighlightColor);
  const toggleAssemblyColorCompleted = usePaletteStore((s) => s.toggleAssemblyColorCompleted);
  const resetAssemblyProgress = usePaletteStore((s) => s.resetAssemblyProgress);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<CountSortMode>('count');
  const [mobileCountsOpen, setMobileCountsOpen] = useState(false);

  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const availableSet = useMemo(
    () => getAvailableColorIdSet({ availableColorsByPalette }, activePalette),
    [availableColorsByPalette, activePalette],
  );

  const visibleColors = useMemo(() => {
    const baseList = onlyAvailableFilter
      ? activePalette.colors.filter((c) => availableSet.has(c.id))
      : activePalette.colors;

    const q = search.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [activePalette.colors, availableSet, onlyAvailableFilter, search]);

  const activeColor = colorMap.get(activeColorId) ?? activePalette.colors[0];

  const colorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const colorId of Object.values(beads)) {
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .map(([id, count]) => ({ color: colorMap.get(id), count }))
      .filter((entry): entry is { color: NonNullable<typeof entry.color>; count: number } =>
        Boolean(entry.color),
      );

    if (sortBy === 'code') {
      return entries.sort((a, b) =>
        a.color.code.localeCompare(b.color.code, 'es', { numeric: true }),
      );
    }
    return entries.sort((a, b) => b.count - a.count);
  }, [beads, colorMap, sortBy]);

  const totalBeads = Object.keys(beads).length;
  const occupancyPercent =
    board.pins.length > 0 ? Math.round((totalBeads / board.pins.length) * 100) : 0;

  const completedSet = useMemo(
    () => new Set(completedAssemblyColorIds),
    [completedAssemblyColorIds],
  );
  const completedUsedColors = colorCounts.filter((entry) => completedSet.has(entry.color.id));
  const completedBeadCount = completedUsedColors.reduce((sum, entry) => sum + entry.count, 0);
  const assemblyPercent = totalBeads > 0 ? Math.round((completedBeadCount / totalBeads) * 100) : 0;

  const handleStartGuidedAssembly = () => {
    const firstPending = colorCounts.find((entry) => !completedSet.has(entry.color.id));
    const target = firstPending ?? colorCounts[0];
    if (!target) return;
    setPinnedHighlightColor(target.color.id);
    setMobileCountsOpen(false);
  };

  const handleSelectColor = (colorId: string) => {
    setActiveColor(colorId);
    if (tool === 'eraser' || tool === 'eyedropper' || tool === 'pan') {
      setTool('pencil');
    }
  };

  return (
    <aside className="palette-dock" aria-label="Paleta de colores y contador">
      <div className="palette-brand-row">
        <button
          type="button"
          className="palette-manage-btn"
          onClick={() => onOpenPaletteManager('inventory')}
          title="Cambiar marca, gestionar colores disponibles en casa o crear paletas"
        >
          <span className="palette-manage-name">{activePalette.name}</span>
          <span className="palette-manage-meta">
            {availableSet.size}/{activePalette.colors.length} · Gestionar
          </span>
        </button>
      </div>

      {activeColor && (
        <div className="active-color-banner">
          <span
            className="bead-swatch bead-swatch-lg"
            style={{ backgroundColor: activeColor.hex }}
            aria-hidden="true"
          />
          <div className="active-color-meta">
            <strong>{activeColor.name}</strong>
            <span>
              Cód. {activeColor.code} · {BEAD_FINISH_LABELS[activeColor.finish]}
            </span>
          </div>
        </div>
      )}

      <div className="palette-filter-row">
        <div
          className="segmented-control palette-scope-toggle"
          role="group"
          aria-label="Filtro de colores"
        >
          <button
            type="button"
            className={`segmented-btn ${onlyAvailableFilter ? 'is-active' : ''}`}
            aria-pressed={onlyAvailableFilter}
            onClick={() => setOnlyAvailableFilter(true)}
          >
            Mis colores ({availableSet.size})
          </button>
          <button
            type="button"
            className={`segmented-btn ${!onlyAvailableFilter ? 'is-active' : ''}`}
            aria-pressed={!onlyAvailableFilter}
            onClick={() => setOnlyAvailableFilter(false)}
          >
            Todos ({activePalette.colors.length})
          </button>
        </div>
        <input
          type="search"
          className="palette-search-input"
          placeholder="Buscar color o código..."
          aria-label="Buscar color por nombre o código"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="palette-section palette-swatches-section">
        <button
          type="button"
          className="mobile-palette-gear"
          aria-label="Gestionar mis colores y marcas"
          title="Gestionar mis colores y marcas"
          onClick={() => onOpenPaletteManager('inventory')}
        >
          ⚙
        </button>

        {visibleColors.length === 0 ? (
          <div className="empty-palette-box">
            <p className="empty-hint">No hay colores con este filtro.</p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearch('');
                setOnlyAvailableFilter(false);
              }}
            >
              Ver todos
            </button>
          </div>
        ) : (
          <div className="swatch-grid" role="listbox" aria-label="Colores disponibles">
            {visibleColors.map((color) => {
              const isSelected = color.id === activeColorId;
              return (
                <button
                  key={color.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`${color.name} (código ${color.code})`}
                  title={`${color.name} · ${color.code}${color.finish !== 'solid' ? ` (${BEAD_FINISH_LABELS[color.finish]})` : ''}`}
                  className={`swatch-btn ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleSelectColor(color.id)}
                >
                  <span
                    className={`bead-swatch bead-finish-${color.finish}`}
                    style={{ backgroundColor: color.hex }}
                  />
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          className={`mobile-counts-trigger ${mobileCountsOpen || pinnedHighlightColorId ? 'is-active' : ''}`}
          aria-expanded={mobileCountsOpen}
          aria-label="Ver recuento de cuentas por color"
          onClick={() => setMobileCountsOpen((v) => !v)}
        >
          {colorCounts.length} col.
        </button>
      </div>

      <div
        className={`palette-section used-colors-section ${mobileCountsOpen ? 'is-mobile-open' : ''}`}
      >
        <div className="used-colors-header">
          <div className="used-colors-title">
            <span className="section-label">Contador ({totalBeads})</span>
            <span className="occupancy-badge">{occupancyPercent}% placa</span>
          </div>
          <div className="used-colors-controls">
            {colorCounts.length > 0 && !pinnedHighlightColorId && (
              <button
                type="button"
                className="sort-pill-btn is-accent-pill"
                title="Iniciar modo montaje guiado color a color"
                onClick={handleStartGuidedAssembly}
              >
                Montar
              </button>
            )}
            {colorCounts.length > 1 && (
              <button
                type="button"
                className="sort-pill-btn"
                title="Cambiar orden del contador"
                onClick={() => setSortBy((prev) => (prev === 'count' ? 'code' : 'count'))}
              >
                {sortBy === 'count' ? 'Por cant.' : 'Por cód.'}
              </button>
            )}
            <button
              type="button"
              className="mobile-counts-close"
              aria-label="Cerrar recuento"
              onClick={() => {
                setHoveredHighlightColor(null);
                setMobileCountsOpen(false);
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {completedUsedColors.length > 0 && (
          <div className="assembly-progress-strip">
            <div className="assembly-progress-head">
              <span>
                Montaje: <strong>{completedUsedColors.length}</strong>/{colorCounts.length} colores
                ({assemblyPercent}%)
              </span>
              <button type="button" className="link-reset-btn" onClick={resetAssemblyProgress}>
                Reiniciar
              </button>
            </div>
            <div className="assembly-progress-track" aria-hidden="true">
              <div className="assembly-progress-fill" style={{ width: `${assemblyPercent}%` }} />
            </div>
          </div>
        )}

        {colorCounts.length === 0 ? (
          <p className="empty-hint">
            Toca o arrastra sobre los pivotes para empezar. Luego pulsa un color aquí para
            resaltarlo al montar.
          </p>
        ) : (
          <ul
            className="used-color-list"
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setHoveredHighlightColor(null);
              }
            }}
          >
            {colorCounts.map(({ color, count }) => {
              const isPinned = pinnedHighlightColorId === color.id;
              const isCompleted = completedSet.has(color.id);
              return (
                <li
                  key={color.id}
                  className={`used-color-item ${isPinned ? 'is-pinned' : ''} ${isCompleted ? 'is-completed' : ''}`}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') {
                      setHoveredHighlightColor(color.id);
                    }
                  }}
                >
                  <button
                    type="button"
                    className={`assembly-check-btn ${isCompleted ? 'is-checked' : ''}`}
                    aria-pressed={isCompleted}
                    aria-label={
                      isCompleted
                        ? `Marcar ${color.name} como pendiente`
                        : `Marcar ${color.name} como montado`
                    }
                    title={isCompleted ? 'Marcar como pendiente' : 'Marcar color como ya montado'}
                    onClick={() => toggleAssemblyColorCompleted(color.id)}
                  >
                    {isCompleted ? '✓' : ''}
                  </button>
                  <button
                    type="button"
                    className="used-color-row"
                    title="Seleccionar este color para dibujar"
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
                    <span className="used-color-code">{color.code}</span>
                    <span className="used-color-name">{color.name}</span>
                    <span className="used-color-count">{count}</span>
                  </button>
                  {activeColor && color.id !== activeColor.id && (
                    <button
                      type="button"
                      className="swap-color-btn"
                      aria-label={`Sustituir ${color.name} por ${activeColor.name}`}
                      title={`Cambiar las ${count} cuentas de ${color.name} por ${activeColor.name}`}
                      onClick={() => {
                        replaceColor(color.id, activeColor.id);
                        setHoveredHighlightColor(null);
                        if (pinnedHighlightColorId === color.id) {
                          setPinnedHighlightColor(null);
                        }
                      }}
                    >
                      ⇄
                    </button>
                  )}
                  <button
                    type="button"
                    className={`highlight-pin-btn ${isPinned ? 'is-active' : ''}`}
                    aria-pressed={isPinned}
                    aria-label={
                      isPinned
                        ? `Dejar de resaltar ${color.name}`
                        : `Resaltar ${color.name} en el lienzo`
                    }
                    title={isPinned ? 'Quitar resaltado' : 'Modo montaje: resaltar en el lienzo'}
                    onClick={() => {
                      togglePinnedHighlightColor(color.id);
                      setMobileCountsOpen(false);
                    }}
                  >
                    ◎
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
