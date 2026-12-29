import { useEffect, useMemo, useState } from 'react';
import {
  BEAD_FINISH_LABELS,
  INVENTORY_PRESETS,
  isValidHexColor,
  remapBeadsToPalette,
  type BeadColor,
  type BeadFinish,
  type ColorPalette,
} from '../../domain/color';
import {
  getActiveColorMap,
  getActivePalette,
  getAllPalettes,
  getAvailableColorIdSet,
  useEditorStore,
  usePaletteStore,
} from '../../store';

type ManagerTab = 'brands' | 'inventory' | 'custom';

interface PaletteManagerModalProps {
  readonly open: boolean;
  readonly initialTab?: ManagerTab;
  readonly onClose: () => void;
}

export function PaletteManagerModal({
  open,
  initialTab = 'inventory',
  onClose,
}: PaletteManagerModalProps) {
  if (!open) return null;
  return <PaletteManagerDialog initialTab={initialTab} onClose={onClose} />;
}

function PaletteManagerDialog({
  initialTab,
  onClose,
}: {
  readonly initialTab: ManagerTab;
  readonly onClose: () => void;
}) {
  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const availableColorsByPalette = usePaletteStore((s) => s.availableColorsByPalette);
  const onlyAvailableFilter = usePaletteStore((s) => s.onlyAvailableFilter);

  const setActivePalette = usePaletteStore((s) => s.setActivePalette);
  const setOnlyAvailableFilter = usePaletteStore((s) => s.setOnlyAvailableFilter);
  const toggleColorAvailable = usePaletteStore((s) => s.toggleColorAvailable);
  const applyInventoryPreset = usePaletteStore((s) => s.applyInventoryPreset);
  const enableAllColors = usePaletteStore((s) => s.enableAllColors);
  const clearAvailableColors = usePaletteStore((s) => s.clearAvailableColors);
  const createCustomPalette = usePaletteStore((s) => s.createCustomPalette);
  const updateCustomPalette = usePaletteStore((s) => s.updateCustomPalette);
  const deleteCustomPalette = usePaletteStore((s) => s.deleteCustomPalette);

  const beads = useEditorStore((s) => s.beads);
  const setActiveColor = useEditorStore((s) => s.setActiveColor);
  const remapBeads = useEditorStore((s) => s.remapBeads);
  const clearBoard = useEditorStore((s) => s.clearBoard);

  const allPalettes = useMemo(() => getAllPalettes({ customPalettes }), [customPalettes]);
  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const availableSet = useMemo(
    () => getAvailableColorIdSet({ availableColorsByPalette }, activePalette),
    [availableColorsByPalette, activePalette],
  );

  const [tab, setTab] = useState<ManagerTab>(initialTab);
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [pendingSwitchPalette, setPendingSwitchPalette] = useState<ColorPalette | null>(null);

  // Custom palette editor state
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [customName, setCustomName] = useState('Mi paleta propia');
  const [customColors, setCustomColors] = useState<BeadColor[]>(() =>
    activePalette.colors.slice(0, 6),
  );
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#E11D48');
  const [newColorFinish, setNewColorFinish] = useState<BeadFinish>('solid');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const beadCount = Object.keys(beads).length;

  const presetsForActive = useMemo(
    () => INVENTORY_PRESETS.filter((p) => p.paletteId === activePalette.id),
    [activePalette.id],
  );

  const filteredInventoryColors = useMemo(() => {
    const q = inventoryQuery.trim().toLowerCase();
    if (!q) return activePalette.colors;
    return activePalette.colors.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [activePalette.colors, inventoryQuery]);

  const selectFirstValidColor = (palette: ColorPalette) => {
    const avail = getAvailableColorIdSet(usePaletteStore.getState(), palette);
    const first = palette.colors.find((c) => avail.has(c.id)) ?? palette.colors[0];
    if (first) {
      setActiveColor(first.id);
    }
  };

  const handleRequestSwitchPalette = (target: ColorPalette) => {
    if (target.id === activePalette.id) return;
    if (beadCount === 0) {
      setActivePalette(target.id);
      selectFirstValidColor(target);
      return;
    }
    setPendingSwitchPalette(target);
  };

  const handleConfirmSwitch = (mode: 'remap' | 'clear') => {
    if (!pendingSwitchPalette) return;
    if (mode === 'remap') {
      const sourceMap = getActiveColorMap({ activePaletteId, customPalettes });
      const remapped = remapBeadsToPalette(beads, sourceMap, pendingSwitchPalette.colors);
      remapBeads(remapped);
    } else {
      clearBoard();
    }
    setActivePalette(pendingSwitchPalette.id);
    selectFirstValidColor(pendingSwitchPalette);
    setPendingSwitchPalette(null);
  };

  const handleAddCustomColor = () => {
    const hex = newColorHex.trim().toUpperCase();
    if (!isValidHexColor(hex)) return;
    const index = customColors.length + 1;
    const code = `M${String(index).padStart(2, '0')}`;
    const name = newColorName.trim() || `Color ${index}`;
    const symbol = String(index).slice(-1);
    const nextColor: BeadColor = {
      id: `${code}-${Date.now().toString(36).slice(-3)}`,
      code,
      name,
      hex,
      symbol,
      finish: newColorFinish,
    };
    setCustomColors((prev) => [...prev, nextColor]);
    setNewColorName('');
  };

  const handleSaveCustomPalette = () => {
    if (customColors.length === 0) return;
    if (editingCustomId) {
      updateCustomPalette(editingCustomId, customName, customColors);
      setActivePalette(editingCustomId);
      setEditingCustomId(null);
    } else {
      const created = createCustomPalette(customName, customColors);
      setActivePalette(created.id);
      if (created.colors[0]) setActiveColor(created.colors[0].id);
    }
    setTab('brands');
  };

  const handleStartEditCustom = (palette: ColorPalette) => {
    setEditingCustomId(palette.id);
    setCustomName(palette.name);
    setCustomColors([...palette.colors]);
    setTab('custom');
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card palette-manager-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="palette-manager-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="palette-manager-title" className="modal-title">
              Colores, marcas e inventario en casa
            </h2>
            <p className="modal-subtitle">
              Activa los abalorios que tienes físicamente o cambia entre Hama Midi, Pyssla y Perler.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar gestor de colores"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {pendingSwitchPalette ? (
          <div
            className="picker-confirm-box"
            role="alertdialog"
            aria-label="Confirmar cambio de paleta"
          >
            <h3>Cambiar a {pendingSwitchPalette.name}</h3>
            <p>
              Tienes {beadCount} {beadCount === 1 ? 'cuenta' : 'cuentas'} en la placa actual.
              Podemos re-mapear automáticamente cada cuenta al color perceptualmente más parecido
              (CIELAB) de <strong>{pendingSwitchPalette.name}</strong>.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPendingSwitchPalette(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleConfirmSwitch('clear')}
              >
                Vaciar placa y cambiar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleConfirmSwitch('remap')}
              >
                Re-mapear al color más parecido
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="category-tabs" role="tablist" aria-label="Secciones de paletas">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'inventory'}
                className={`category-tab ${tab === 'inventory' ? 'is-active' : ''}`}
                onClick={() => setTab('inventory')}
              >
                Mis colores ({availableSet.size}/{activePalette.colors.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'brands'}
                className={`category-tab ${tab === 'brands' ? 'is-active' : ''}`}
                onClick={() => setTab('brands')}
              >
                Marcas y paletas
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'custom'}
                className={`category-tab ${tab === 'custom' ? 'is-active' : ''}`}
                onClick={() => setTab('custom')}
              >
                {editingCustomId ? 'Editando paleta' : 'Nueva paleta propia'}
              </button>
            </div>

            {tab === 'inventory' && (
              <div className="inventory-tab">
                <div className="preset-bar">
                  <span className="section-label">Surtidos rápidos ({activePalette.name})</span>
                  <div className="preset-chips">
                    {presetsForActive.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="preset-chip"
                        title={preset.description}
                        onClick={() => applyInventoryPreset(activePalette.id, preset.colorIds)}
                      >
                        {preset.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="preset-chip"
                      onClick={() => enableAllColors(activePalette.id)}
                    >
                      Activar todos ({activePalette.colors.length})
                    </button>
                    <button
                      type="button"
                      className="preset-chip"
                      onClick={() => clearAvailableColors(activePalette.id)}
                    >
                      Desmarcar todos
                    </button>
                  </div>
                </div>

                <div className="inventory-toolbar">
                  <input
                    type="search"
                    className="search-input"
                    placeholder="Buscar por nombre o código (ej. 05, turquesa, pastel)..."
                    value={inventoryQuery}
                    onChange={(e) => setInventoryQuery(e.target.value)}
                  />
                  <label className="inventory-filter-check">
                    <input
                      type="checkbox"
                      checked={onlyAvailableFilter}
                      onChange={(e) => setOnlyAvailableFilter(e.target.checked)}
                    />
                    <span>Usar solo mis colores en el editor</span>
                  </label>
                </div>

                <div className="inventory-grid" role="group" aria-label="Inventario de colores">
                  {filteredInventoryColors.map((color) => {
                    const checked = availableSet.has(color.id);
                    return (
                      <button
                        key={color.id}
                        type="button"
                        aria-pressed={checked}
                        className={`inventory-item ${checked ? 'is-checked' : ''}`}
                        onClick={() => toggleColorAvailable(activePalette.id, color.id)}
                      >
                        <span
                          className="bead-swatch bead-swatch-sm"
                          style={{ backgroundColor: color.hex }}
                          aria-hidden="true"
                        />
                        <span className="inventory-item-text">
                          <strong>{color.name}</strong>
                          <span>
                            {color.code}
                            {color.finish !== 'solid'
                              ? ` · ${BEAD_FINISH_LABELS[color.finish]}`
                              : ''}
                          </span>
                        </span>
                        <span className="inventory-check" aria-hidden="true">
                          {checked ? '✓' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'brands' && (
              <div className="brands-list">
                {allPalettes.map((palette) => {
                  const isActive = palette.id === activePalette.id;
                  const availCount = getAvailableColorIdSet(
                    { availableColorsByPalette },
                    palette,
                  ).size;
                  return (
                    <div key={palette.id} className={`brand-card ${isActive ? 'is-selected' : ''}`}>
                      <div className="brand-card-main">
                        <div className="brand-card-header">
                          <strong>{palette.name}</strong>
                          <span className="brand-badge">
                            {availCount}/{palette.colors.length} colores
                          </span>
                        </div>
                        <p className="brand-card-desc">{palette.description}</p>
                        <div className="brand-preview-dots" aria-hidden="true">
                          {palette.colors.slice(0, 14).map((c) => (
                            <span
                              key={c.id}
                              className="brand-dot"
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="brand-card-actions">
                        {isActive ? (
                          <span className="active-tag">Activa</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleRequestSwitchPalette(palette)}
                          >
                            Usar
                          </button>
                        )}
                        {palette.isCustom && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleStartEditCustom(palette)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => deleteCustomPalette(palette.id)}
                            >
                              Eliminar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'custom' && (
              <div className="custom-palette-editor">
                <label className="subconfig-field">
                  <span>Nombre de la paleta</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ej. Mi caja de colores pastel"
                  />
                </label>

                <div className="custom-add-row">
                  <input
                    type="color"
                    aria-label="Selector de color HEX"
                    value={isValidHexColor(newColorHex) ? newColorHex : '#E11D48'}
                    onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                    className="color-picker-input"
                  />
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Nombre del color (ej. Coral vivo)"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                  />
                  <select
                    aria-label="Acabado del abalorio"
                    value={newColorFinish}
                    onChange={(e) => setNewColorFinish(e.target.value as BeadFinish)}
                    className="finish-select"
                  >
                    {(Object.keys(BEAD_FINISH_LABELS) as BeadFinish[]).map((finish) => (
                      <option key={finish} value={finish}>
                        {BEAD_FINISH_LABELS[finish]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleAddCustomColor}
                  >
                    Añadir
                  </button>
                </div>

                <div className="custom-color-chips">
                  {customColors.map((color) => (
                    <span key={color.id} className="custom-color-chip">
                      <span
                        className="bead-swatch bead-swatch-sm"
                        style={{ backgroundColor: color.hex }}
                        aria-hidden="true"
                      />
                      <span>{color.name}</span>
                      <button
                        type="button"
                        aria-label={`Quitar ${color.name}`}
                        onClick={() =>
                          setCustomColors((prev) => prev.filter((c) => c.id !== color.id))
                        }
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>

                <div className="modal-actions">
                  {editingCustomId && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setEditingCustomId(null);
                        setTab('brands');
                      }}
                    >
                      Cancelar edición
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={customColors.length === 0}
                    onClick={handleSaveCustomPalette}
                  >
                    Guardar y activar paleta
                  </button>
                </div>
              </div>
            )}

            <div className="picker-summary-bar">
              <div className="picker-summary-info">
                <strong>{activePalette.name}</strong>
                <span>
                  {availableSet.size} de {activePalette.colors.length} colores en tu inventario
                </span>
              </div>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Listo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
