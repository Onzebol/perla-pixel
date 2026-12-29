import { useEffect, useMemo, useState } from 'react';
import {
  BEAD_SIZE_LABELS,
  createBoard,
  formatDimensionsCm,
  getPhysicalDimensions,
  isOwnedBoardKind,
  MAX_CUSTOM_DIMENSION,
  MAX_MULTI_PLATES,
  MIN_CUSTOM_DIMENSION,
  MIN_MULTI_PLATES,
  normalizeBoardConfig,
  type BeadSize,
  type BoardConfig,
  type BoardGeometry,
} from '../../domain/boards';
import { useEditorStore } from '../../store';
import { BoardThumbnail } from './BoardThumbnail';

interface BoardPickerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

type PickerTab = 'mine' | BoardGeometry;

const CATEGORIES: ReadonlyArray<{ id: PickerTab; label: string }> = [
  { id: 'mine', label: '★ Mis placas' },
  { id: 'square', label: 'Cuadrada' },
  { id: 'hex', label: 'Hexagonal' },
  { id: 'circle', label: 'Circular' },
  { id: 'shaped', label: 'Siluetas' },
];

interface StaticBoardOption {
  readonly config: Extract<
    BoardConfig,
    { kind: Exclude<BoardConfig['kind'], 'square-multi' | 'square-custom'> }
  >;
  readonly name: string;
  readonly meta: string;
}

const OWNED_BOARD_OPTIONS: readonly StaticBoardOption[] = [
  { config: { kind: 'square-medium' }, name: 'Cuadrada mediana', meta: '21 × 21 · 441 pivotes' },
  { config: { kind: 'circle-small' }, name: 'Círculo pequeño', meta: '7 anillos · 169 pivotes' },
  { config: { kind: 'star-small' }, name: 'Estrella pequeña', meta: '181 pivotes' },
  { config: { kind: 'heart-small' }, name: 'Corazón pequeño', meta: '169 pivotes' },
  { config: { kind: 'flower' }, name: 'Flor (7 pétalos)', meta: '130 pivotes' },
  { config: { kind: 'cat' }, name: 'Gato', meta: '189 pivotes' },
  { config: { kind: 'bunny' }, name: 'Conejo', meta: '173 pivotes' },
  { config: { kind: 'pony' }, name: 'Poni / Caballo', meta: '355 pivotes' },
];

function OwnedBadge() {
  return (
    <span className="board-owned-star" title="Tu placa real" aria-label="Tu placa real">
      ★
    </span>
  );
}

function getCategoryForConfig(config: BoardConfig): PickerTab {
  if (isOwnedBoardKind(config.kind)) return 'mine';
  if (config.kind.startsWith('square')) return 'square';
  if (config.kind.startsWith('hex')) return 'hex';
  if (config.kind.startsWith('circle')) return 'circle';
  return 'shaped';
}

function configsEqual(a: BoardConfig, b: BoardConfig): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'square-multi' && b.kind === 'square-multi') {
    return a.platesX === b.platesX && a.platesY === b.platesY;
  }
  if (a.kind === 'square-custom' && b.kind === 'square-custom') {
    return a.width === b.width && a.height === b.height;
  }
  return true;
}

export function BoardPickerModal({ open, onClose }: BoardPickerModalProps) {
  if (!open) return null;
  return <BoardPickerDialog onClose={onClose} />;
}

function BoardPickerDialog({ onClose }: { readonly onClose: () => void }) {
  const currentConfig = useEditorStore((s) => s.boardConfig);
  const currentBeadSize = useEditorStore((s) => s.beadSize);
  const beadCount = useEditorStore((s) => Object.keys(s.beads).length);
  const changeBoard = useEditorStore((s) => s.changeBoard);
  const setBeadSize = useEditorStore((s) => s.setBeadSize);

  const [category, setCategory] = useState<PickerTab>(() => getCategoryForConfig(currentConfig));
  const [draftConfig, setDraftConfig] = useState<BoardConfig>(currentConfig);
  const [draftBeadSize, setDraftBeadSize] = useState<BeadSize>(currentBeadSize);
  const [platesX, setPlatesX] = useState(
    currentConfig.kind === 'square-multi' ? currentConfig.platesX : 2,
  );
  const [platesY, setPlatesY] = useState(
    currentConfig.kind === 'square-multi' ? currentConfig.platesY : 2,
  );
  const [customWidth, setCustomWidth] = useState(
    currentConfig.kind === 'square-custom' ? currentConfig.width : 20,
  );
  const [customHeight, setCustomHeight] = useState(
    currentConfig.kind === 'square-custom' ? currentConfig.height : 20,
  );
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const effectiveConfig = useMemo<BoardConfig>(() => {
    if (draftConfig.kind === 'square-multi') {
      return normalizeBoardConfig({ kind: 'square-multi', platesX, platesY });
    }
    if (draftConfig.kind === 'square-custom') {
      return normalizeBoardConfig({
        kind: 'square-custom',
        width: customWidth,
        height: customHeight,
      });
    }
    return draftConfig;
  }, [customHeight, customWidth, draftConfig, platesX, platesY]);

  const previewBoard = useMemo(() => createBoard(effectiveConfig), [effectiveConfig]);
  const previewDims = useMemo(
    () => getPhysicalDimensions(previewBoard, draftBeadSize),
    [previewBoard, draftBeadSize],
  );

  const boardChanged = !configsEqual(effectiveConfig, currentConfig);

  const handleApplyClick = () => {
    setBeadSize(draftBeadSize);
    if (!boardChanged) {
      onClose();
      return;
    }
    if (beadCount > 0) {
      setAwaitingConfirm(true);
      return;
    }
    changeBoard(effectiveConfig, 'clear');
    onClose();
  };

  const handleConfirmChange = (mode: 'adapt' | 'clear') => {
    setBeadSize(draftBeadSize);
    changeBoard(effectiveConfig, mode);
    setAwaitingConfirm(false);
    onClose();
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
        className="modal-card board-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-picker-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="board-picker-title" className="modal-title">
              Elegir base y tamaño de cuenta
            </h2>
            <p className="modal-subtitle">
              Dimensiones basadas en placas comerciales reales (Hama, Pyssla y Perler).
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar selector de base"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {awaitingConfirm ? (
          <div
            className="picker-confirm-box"
            role="alertdialog"
            aria-label="Confirmar cambio de base"
          >
            <h3>
              Ya tienes {beadCount === 1 ? '1 cuenta' : `${beadCount} cuentas`} en la placa actual
            </h3>
            <p>
              Vas a cambiar a <strong>{previewBoard.name}</strong> ({previewBoard.pins.length}{' '}
              pivotes · {formatDimensionsCm(previewDims)}). ¿Qué quieres hacer con tu dibujo actual?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAwaitingConfirm(false)}
              >
                Volver
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleConfirmChange('clear')}
              >
                Empezar base vacía
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleConfirmChange('adapt')}
              >
                Adaptar y centrar dibujo
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="category-tabs" role="tablist" aria-label="Categorías de base">
              {CATEGORIES.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={category === tab.id}
                  className={`category-tab ${tab.id === 'mine' ? 'is-mine-tab' : ''} ${category === tab.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setCategory(tab.id);
                    if (tab.id === 'mine' && !isOwnedBoardKind(draftConfig.kind)) {
                      setDraftConfig({ kind: 'square-medium' });
                    } else if (tab.id === 'square' && !draftConfig.kind.startsWith('square')) {
                      setDraftConfig({ kind: 'square-large' });
                    } else if (tab.id === 'hex' && !draftConfig.kind.startsWith('hex')) {
                      setDraftConfig({ kind: 'hex-large' });
                    } else if (tab.id === 'circle' && !draftConfig.kind.startsWith('circle')) {
                      setDraftConfig({ kind: 'circle-large' });
                    } else if (
                      tab.id === 'shaped' &&
                      (draftConfig.kind.startsWith('square') ||
                        draftConfig.kind.startsWith('hex') ||
                        draftConfig.kind.startsWith('circle'))
                    ) {
                      setDraftConfig({ kind: 'heart-small' });
                    }
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="board-options-grid">
              {category === 'mine' &&
                OWNED_BOARD_OPTIONS.map((opt) => (
                  <button
                    key={opt.config.kind}
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === opt.config.kind ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig(opt.config)}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind={opt.config.kind} />
                    <span className="board-option-name">{opt.name}</span>
                    <span className="board-option-meta">{opt.meta}</span>
                  </button>
                ))}

              {category === 'square' && (
                <>
                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'square-small' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'square-small' })}
                  >
                    <BoardThumbnail kind="square-small" />
                    <span className="board-option-name">Cuadrada pequeña</span>
                    <span className="board-option-meta">14 × 14 · 196 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'square-medium' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'square-medium' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="square-medium" />
                    <span className="board-option-name">Cuadrada mediana</span>
                    <span className="board-option-meta">21 × 21 · 441 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'square-large' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'square-large' })}
                  >
                    <BoardThumbnail kind="square-large" />
                    <span className="board-option-name">Cuadrada estándar</span>
                    <span className="board-option-meta">29 × 29 · 841 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'square-multi' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'square-multi', platesX, platesY })}
                  >
                    <BoardThumbnail kind="square-multi" />
                    <span className="board-option-name">Multi-placa encajable</span>
                    <span className="board-option-meta">
                      {platesX}×{platesY} placas de 29×29
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'square-custom' ? 'is-selected' : ''}`}
                    onClick={() =>
                      setDraftConfig({
                        kind: 'square-custom',
                        width: customWidth,
                        height: customHeight,
                      })
                    }
                  >
                    <BoardThumbnail kind="square-custom" />
                    <span className="board-option-name">Rectangular libre</span>
                    <span className="board-option-meta">
                      {customWidth} × {customHeight} pivotes
                    </span>
                  </button>
                </>
              )}

              {category === 'hex' && (
                <>
                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'hex-small' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'hex-small' })}
                  >
                    <BoardThumbnail kind="hex-small" />
                    <span className="board-option-name">Hexágono pequeño</span>
                    <span className="board-option-meta">Radio 8 · 169 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'hex-medium' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'hex-medium' })}
                  >
                    <BoardThumbnail kind="hex-medium" />
                    <span className="board-option-name">Hexágono mediano</span>
                    <span className="board-option-meta">Radio 13 · 469 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'hex-large' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'hex-large' })}
                  >
                    <BoardThumbnail kind="hex-large" />
                    <span className="board-option-name">Hexágono grande</span>
                    <span className="board-option-meta">Radio 16 · 721 pivotes</span>
                  </button>
                </>
              )}

              {category === 'circle' && (
                <>
                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'circle-small' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'circle-small' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="circle-small" />
                    <span className="board-option-name">Círculo pequeño</span>
                    <span className="board-option-meta">7 anillos · 169 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'circle-large' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'circle-large' })}
                  >
                    <BoardThumbnail kind="circle-large" />
                    <span className="board-option-name">Círculo grande</span>
                    <span className="board-option-meta">14 anillos · 631 pivotes</span>
                  </button>
                </>
              )}

              {category === 'shaped' && (
                <>
                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'heart-small' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'heart-small' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="heart-small" />
                    <span className="board-option-name">Corazón pequeño</span>
                    <span className="board-option-meta">169 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'heart-large' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'heart-large' })}
                  >
                    <BoardThumbnail kind="heart-large" />
                    <span className="board-option-name">Corazón grande</span>
                    <span className="board-option-meta">332 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'star-small' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'star-small' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="star-small" />
                    <span className="board-option-name">Estrella pequeña</span>
                    <span className="board-option-meta">181 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card ${draftConfig.kind === 'star-large' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'star-large' })}
                  >
                    <BoardThumbnail kind="star-large" />
                    <span className="board-option-name">Estrella grande</span>
                    <span className="board-option-meta">253 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'flower' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'flower' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="flower" />
                    <span className="board-option-name">Flor (7 pétalos)</span>
                    <span className="board-option-meta">130 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'cat' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'cat' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="cat" />
                    <span className="board-option-name">Gato</span>
                    <span className="board-option-meta">189 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'bunny' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'bunny' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="bunny" />
                    <span className="board-option-name">Conejo</span>
                    <span className="board-option-meta">173 pivotes</span>
                  </button>

                  <button
                    type="button"
                    className={`board-option-card is-owned ${draftConfig.kind === 'pony' ? 'is-selected' : ''}`}
                    onClick={() => setDraftConfig({ kind: 'pony' })}
                  >
                    <OwnedBadge />
                    <BoardThumbnail kind="pony" />
                    <span className="board-option-name">Poni / Caballo</span>
                    <span className="board-option-meta">355 pivotes</span>
                  </button>
                </>
              )}
            </div>

            {draftConfig.kind === 'square-multi' && (
              <div className="subconfig-panel">
                <label className="subconfig-field">
                  <span>
                    Placas de ancho ({MIN_MULTI_PLATES}–{MAX_MULTI_PLATES})
                  </span>
                  <input
                    type="number"
                    min={MIN_MULTI_PLATES}
                    max={MAX_MULTI_PLATES}
                    value={platesX}
                    onChange={(e) => setPlatesX(Number(e.target.value))}
                  />
                </label>
                <label className="subconfig-field">
                  <span>
                    Placas de alto ({MIN_MULTI_PLATES}–{MAX_MULTI_PLATES})
                  </span>
                  <input
                    type="number"
                    min={MIN_MULTI_PLATES}
                    max={MAX_MULTI_PLATES}
                    value={platesY}
                    onChange={(e) => setPlatesY(Number(e.target.value))}
                  />
                </label>
              </div>
            )}

            {draftConfig.kind === 'square-custom' && (
              <div className="subconfig-panel">
                <label className="subconfig-field">
                  <span>
                    Ancho en pivotes ({MIN_CUSTOM_DIMENSION}–{MAX_CUSTOM_DIMENSION})
                  </span>
                  <input
                    type="number"
                    min={MIN_CUSTOM_DIMENSION}
                    max={MAX_CUSTOM_DIMENSION}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(Number(e.target.value))}
                  />
                </label>
                <label className="subconfig-field">
                  <span>
                    Alto en pivotes ({MIN_CUSTOM_DIMENSION}–{MAX_CUSTOM_DIMENSION})
                  </span>
                  <input
                    type="number"
                    min={MIN_CUSTOM_DIMENSION}
                    max={MAX_CUSTOM_DIMENSION}
                    value={customHeight}
                    onChange={(e) => setCustomHeight(Number(e.target.value))}
                  />
                </label>
              </div>
            )}

            <div className="bead-size-section">
              <span className="section-label">Tamaño físico de abalorio</span>
              <div
                className="bead-size-grid"
                role="radiogroup"
                aria-label="Tamaño físico de abalorio"
              >
                {(['midi', 'mini', 'maxi'] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={draftBeadSize === size}
                    className={`bead-size-card ${draftBeadSize === size ? 'is-selected' : ''}`}
                    onClick={() => setDraftBeadSize(size)}
                  >
                    <strong>{BEAD_SIZE_LABELS[size].name}</strong>
                    <span>{BEAD_SIZE_LABELS[size].detail}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="picker-summary-bar" aria-live="polite">
              <div className="picker-summary-info">
                <strong>{previewBoard.name}</strong>
                <span>
                  {previewBoard.pins.length.toLocaleString('es-ES')} pivotes ·{' '}
                  {formatDimensionsCm(previewDims)} ({BEAD_SIZE_LABELS[draftBeadSize].name})
                </span>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary" onClick={handleApplyClick}>
                  Aplicar base
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
