import { useEffect, useMemo, useRef, useState } from 'react';
import { triggerFileDownload } from '../../canvas';
import { createBoard, isOwnedBoardKind, type BoardConfig } from '../../domain/boards';
import { BUILTIN_PALETTES_MAP } from '../../domain/color';
import {
  parseProjectFile,
  PROJECT_FILE_EXTENSION,
  sanitizeFilename,
  serializeProjectFile,
  STARTER_TEMPLATES,
  type PerlaPixelProject,
  type StarterTemplate,
} from '../../domain/project';
import { getActivePalette, useEditorStore, usePaletteStore, useProjectsStore } from '../../store';

interface ProjectsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

function ProjectThumbnail({ project }: { readonly project: PerlaPixelProject }) {
  const { viewBox, dots } = useMemo(() => {
    const board = createBoard(project.boardConfig);
    const palette =
      project.customPalette ??
      BUILTIN_PALETTES_MAP.get(project.paletteId) ??
      BUILTIN_PALETTES_MAP.get('hama-midi')!;
    const colorMap = new Map(palette.colors.map((c) => [c.id, c.hex]));
    const pad = 1;
    const vb = `${board.bounds.minX - pad} ${board.bounds.minY - pad} ${board.bounds.width + pad * 2} ${board.bounds.height + pad * 2}`;

    const list: Array<{ id: string; x: number; y: number; fill: string }> = [];
    for (const [pinId, colorId] of Object.entries(project.beads)) {
      const pin = board.pinById.get(pinId);
      const fill = colorMap.get(colorId);
      if (pin && fill) {
        list.push({ id: pinId, x: pin.x, y: pin.y, fill });
      }
    }
    return { viewBox: vb, dots: list };
  }, [project]);

  return (
    <svg viewBox={viewBox} className="project-thumb" aria-hidden="true">
      {dots.map((d) => (
        <circle key={d.id} cx={d.x} cy={d.y} r="0.45" fill={d.fill} />
      ))}
    </svg>
  );
}

type TemplateFilter =
  | 'all'
  | 'mine'
  | 'square'
  | 'circle'
  | 'hex'
  | 'heart'
  | 'star'
  | 'flower'
  | 'cat'
  | 'bunny'
  | 'pony';

const TEMPLATE_FILTERS: ReadonlyArray<{ id: TemplateFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'mine', label: '★ Mis placas' },
  { id: 'square', label: 'Cuadradas' },
  { id: 'circle', label: 'Circulares' },
  { id: 'hex', label: 'Hexagonales' },
  { id: 'heart', label: 'Corazón' },
  { id: 'star', label: 'Estrella' },
  { id: 'flower', label: 'Flor' },
  { id: 'cat', label: 'Gato' },
  { id: 'bunny', label: 'Conejo' },
  { id: 'pony', label: 'Poni / Caballo' },
];

function matchesTemplateFilter(kind: BoardConfig['kind'], filter: TemplateFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'mine':
      return isOwnedBoardKind(kind);
    case 'square':
      return kind.startsWith('square');
    case 'circle':
      return kind.startsWith('circle');
    case 'hex':
      return kind.startsWith('hex');
    case 'heart':
      return kind.startsWith('heart');
    case 'star':
      return kind.startsWith('star');
    default:
      return kind === filter;
  }
}

export function ProjectsModal({ open, onClose }: ProjectsModalProps) {
  if (!open) return null;
  return <ProjectsDialog onClose={onClose} />;
}

function ProjectsDialog({ onClose }: { readonly onClose: () => void }) {
  const boardConfig = useEditorStore((s) => s.boardConfig);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beads = useEditorStore((s) => s.beads);
  const loadProject = useEditorStore((s) => s.loadProject);
  const clearBoard = useEditorStore((s) => s.clearBoard);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const setActivePalette = usePaletteStore((s) => s.setActivePalette);
  const importCustomPalette = usePaletteStore((s) => s.importCustomPalette);

  const currentProjectId = useProjectsStore((s) => s.currentProjectId);
  const currentProjectName = useProjectsStore((s) => s.currentProjectName);
  const currentCreatedAt = useProjectsStore((s) => s.currentCreatedAt);
  const projects = useProjectsStore((s) => s.projects);
  const hydrate = useProjectsStore((s) => s.hydrate);
  const setCurrentMeta = useProjectsStore((s) => s.setCurrentMeta);
  const saveSnapshot = useProjectsStore((s) => s.saveSnapshot);
  const startNewProject = useProjectsStore((s) => s.startNewProject);
  const renameProject = useProjectsStore((s) => s.renameProject);
  const duplicateProject = useProjectsStore((s) => s.duplicateProject);
  const deleteProject = useProjectsStore((s) => s.deleteProject);

  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );

  const [activeTab, setActiveTab] = useState<'saved' | 'templates'>('saved');
  const [templateFilter, setTemplateFilter] = useState<TemplateFilter>('all');
  const [nameDraft, setNameDraft] = useState(currentProjectName);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingText, setRenamingText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSaveCurrentName = async () => {
    const clean = nameDraft.trim() || 'Diseño sin título';
    setNameDraft(clean);
    setCurrentMeta({ name: clean });
    await saveSnapshot({
      boardConfig,
      beadSize,
      paletteId: activePalette.id,
      ...(activePalette.isCustom ? { customPalette: activePalette } : {}),
      beads: { ...beads },
    });
    setStatusMessage('Proyecto guardado en tu galería local.');
  };

  const handleExportFile = () => {
    const json = serializeProjectFile({
      name: nameDraft.trim() || currentProjectName,
      createdAt: currentCreatedAt,
      boardConfig,
      beadSize,
      palette: activePalette,
      beads,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerFileDownload(
      url,
      `${sanitizeFilename(nameDraft || currentProjectName)}${PROJECT_FILE_EXTENSION}`,
    );
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage('Archivo .perlapixel descargado.');
  };

  const handleImportFile = async (file: File | null | undefined) => {
    if (!file) return;
    setFileError(null);
    try {
      const text = await file.text();
      const parsed = parseProjectFile(text);
      if (!parsed.ok) {
        setFileError(parsed.error);
        return;
      }

      if (parsed.data.customPalette) {
        importCustomPalette(parsed.data.customPalette);
      } else {
        setActivePalette(parsed.data.paletteId);
      }

      loadProject({
        boardConfig: parsed.data.boardConfig,
        beadSize: parsed.data.beadSize,
        beads: parsed.data.beads,
      });

      startNewProject(parsed.data.name);
      await saveSnapshot({
        boardConfig: parsed.data.boardConfig,
        beadSize: parsed.data.beadSize,
        paletteId: parsed.data.paletteId,
        ...(parsed.data.customPalette ? { customPalette: parsed.data.customPalette } : {}),
        beads: parsed.data.beads,
      });
      onClose();
    } catch {
      setFileError('No se pudo leer el archivo seleccionado.');
    }
  };

  const handleOpenProject = (project: PerlaPixelProject) => {
    if (project.customPalette) {
      importCustomPalette(project.customPalette);
    } else {
      setActivePalette(project.paletteId);
    }
    loadProject({
      boardConfig: project.boardConfig,
      beadSize: project.beadSize,
      beads: project.beads,
    });
    setCurrentMeta({
      id: project.id,
      name: project.name,
      createdAt: project.createdAt,
    });
    onClose();
  };

  const handleCreateFresh = () => {
    startNewProject('Diseño sin título');
    clearBoard();
    onClose();
  };

  const handleOpenTemplate = (template: StarterTemplate) => {
    setActivePalette(template.paletteId);
    loadProject({
      boardConfig: template.boardConfig,
      beadSize: template.beadSize,
      beads: { ...template.beads },
    });
    startNewProject(template.name);
    onClose();
  };

  const filteredTemplates = useMemo(
    () =>
      STARTER_TEMPLATES.filter((tpl) =>
        matchesTemplateFilter(tpl.boardConfig.kind, templateFilter),
      ),
    [templateFilter],
  );

  const boardNamesByKind = useMemo(() => {
    const map = new Map<string, string>();
    for (const tpl of STARTER_TEMPLATES) {
      if (!map.has(tpl.boardConfig.kind)) {
        map.set(tpl.boardConfig.kind, createBoard(tpl.boardConfig).name);
      }
    }
    return map;
  }, []);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card projects-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="projects-modal-title" className="modal-title">
              Mis diseños y archivos .perlapixel
            </h2>
            <p className="modal-subtitle">
              Guardado automático en este navegador + copia de seguridad en archivo local.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar galería de diseños"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".perlapixel,application/json"
          className="sr-only-input"
          aria-label="Importar archivo .perlapixel"
          onChange={(e) => {
            void handleImportFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {fileError && (
          <div className="import-error" role="alert">
            {fileError}
          </div>
        )}
        {statusMessage && (
          <div className="project-status-ok" role="status">
            {statusMessage}
          </div>
        )}

        <div
          className="segmented-control templates-tab-bar"
          role="tablist"
          aria-label="Secciones de proyectos"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            className={`segmented-btn ${activeTab === 'saved' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('saved')}
          >
            Mis diseños ({projects.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'templates'}
            className={`segmented-btn ${activeTab === 'templates' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('templates')}
          >
            Plantillas de ejemplo ({STARTER_TEMPLATES.length})
          </button>
        </div>

        {activeTab === 'templates' ? (
          <div className="projects-gallery-section">
            <span className="section-label">
              Plantillas listas para abrir, editar o montar con tu maletín (
              {filteredTemplates.length})
            </span>
            <div
              className="template-filter-bar"
              role="group"
              aria-label="Filtrar plantillas por placa"
            >
              {TEMPLATE_FILTERS.map((f) => {
                const count = STARTER_TEMPLATES.filter((t) =>
                  matchesTemplateFilter(t.boardConfig.kind, f.id),
                ).length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={templateFilter === f.id}
                    className={`template-filter-chip ${f.id === 'mine' ? 'is-mine-tab' : ''} ${templateFilter === f.id ? 'is-active' : ''}`}
                    onClick={() => setTemplateFilter(f.id)}
                  >
                    {f.label} ({count})
                  </button>
                );
              })}
            </div>
            <div className="projects-grid">
              {filteredTemplates.map((tpl) => {
                const count = Object.keys(tpl.beads).length;
                const boardName = boardNamesByKind.get(tpl.boardConfig.kind) ?? '';
                const isOwned = isOwnedBoardKind(tpl.boardConfig.kind);
                const fakeProject: PerlaPixelProject = {
                  id: tpl.id,
                  name: tpl.name,
                  createdAt: '',
                  updatedAt: '',
                  boardConfig: tpl.boardConfig,
                  beadSize: tpl.beadSize,
                  paletteId: tpl.paletteId,
                  beads: tpl.beads,
                };
                return (
                  <article
                    key={tpl.id}
                    className={`project-card ${isOwned ? 'is-owned-template' : ''}`}
                  >
                    <ProjectThumbnail project={fakeProject} />
                    <div className="project-card-info">
                      <strong>{tpl.name}</strong>
                      <span className="project-card-meta">
                        {tpl.category} · {count} cuentas ·{' '}
                        {isOwned && (
                          <span
                            className="board-owned-inline-star"
                            title="Tu placa real"
                            aria-label="Tu placa real"
                          >
                            ★
                          </span>
                        )}
                        {boardName}
                      </span>
                      <div className="project-card-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleOpenTemplate(tpl)}
                        >
                          Abrir plantilla
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <div className="current-project-bar">
              <label className="current-project-name-field">
                <span>Nombre del diseño actual</span>
                <input
                  type="text"
                  className="search-input"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveCurrentName();
                  }}
                />
              </label>
              <div className="current-project-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleSaveCurrentName()}
                >
                  Guardar ahora
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportFile}
                >
                  Exportar .perlapixel
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Importar archivo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCreateFresh}
                >
                  + Nuevo diseño
                </button>
              </div>
            </div>

            <div className="projects-gallery-section">
              <span className="section-label">Galería guardada ({projects.length})</span>
              {projects.length === 0 ? (
                <p className="empty-hint">
                  Todavía no tienes diseños guardados. En cuanto dibujes o pulses «Guardar ahora»
                  aparecerán aquí automáticamente.
                </p>
              ) : (
                <div className="projects-grid">
                  {projects.map((project) => {
                    const isCurrent = project.id === currentProjectId;
                    const count = Object.keys(project.beads).length;
                    const dateLabel = new Date(project.updatedAt).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <article
                        key={project.id}
                        className={`project-card ${isCurrent ? 'is-current' : ''}`}
                      >
                        <ProjectThumbnail project={project} />
                        <div className="project-card-info">
                          {renamingId === project.id ? (
                            <div className="project-rename-row">
                              <input
                                type="text"
                                className="search-input"
                                aria-label="Nuevo nombre del diseño"
                                value={renamingText}
                                onChange={(e) => setRenamingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    void renameProject(project.id, renamingText);
                                    setRenamingId(null);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  void renameProject(project.id, renamingText);
                                  setRenamingId(null);
                                }}
                              >
                                OK
                              </button>
                            </div>
                          ) : (
                            <strong>
                              {project.name}
                              {isCurrent ? ' (abierto)' : ''}
                            </strong>
                          )}
                          <span className="project-card-meta">
                            {count} cuentas · {dateLabel}
                          </span>

                          {confirmDeleteId === project.id ? (
                            <div className="project-delete-confirm">
                              <span>¿Eliminar este diseño?</span>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => {
                                  void deleteProject(project.id);
                                  setConfirmDeleteId(null);
                                }}
                              >
                                Sí, eliminar
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="project-card-actions">
                              {!isCurrent && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => handleOpenProject(project)}
                                >
                                  Abrir
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setRenamingId(project.id);
                                  setRenamingText(project.name);
                                }}
                              >
                                Renombrar
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void duplicateProject(project.id)}
                              >
                                Duplicar
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setConfirmDeleteId(project.id)}
                              >
                                Eliminar
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
