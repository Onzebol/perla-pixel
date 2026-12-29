import { useEffect, useMemo, useRef, useState } from 'react';
import { BEAD_SIZE_LABELS } from '../../domain/boards';
import {
  buildShareUrl,
  encodeProjectToShareToken,
  MAX_RECOMMENDED_SHARE_URL_LENGTH,
} from '../../domain/project';
import { getActivePalette, useEditorStore, usePaletteStore } from '../../store';

interface ShareModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ShareModal({ open, onClose }: ShareModalProps) {
  if (!open) return null;
  return <ShareDialog onClose={onClose} />;
}

function ShareDialog({ onClose }: { readonly onClose: () => void }) {
  const board = useEditorStore((s) => s.board);
  const boardConfig = useEditorStore((s) => s.boardConfig);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beads = useEditorStore((s) => s.beads);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const shareUrl = useMemo(() => {
    const token = encodeProjectToShareToken({
      boardConfig,
      beadSize,
      palette: activePalette,
      beads,
    });
    const baseHref =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://onzebol.github.io/perla-pixel/';
    return buildShareUrl(baseHref, token);
  }, [activePalette, beadSize, beads, boardConfig]);

  const beadCount = Object.keys(beads).length;
  const isVeryLong = shareUrl.length > MAX_RECOMMENDED_SHARE_URL_LENGTH;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    setCopyError(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else if (inputRef.current) {
        inputRef.current.select();
        document.execCommand('copy');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      if (inputRef.current) {
        inputRef.current.select();
      }
      setCopyError('No se pudo copiar automáticamente. Selecciona y copia el enlace manualmente.');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `Diseño de abalorios — ${board.name}`,
        text: `Mira este patrón de ${beadCount} abalorios en Perla Pixel:`,
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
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
        className="modal-card share-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="share-modal-title" className="modal-title">
              Compartir diseño mediante enlace
            </h2>
            <p className="modal-subtitle">
              Todo el patrón viaja comprimido en el enlace, sin servidores ni base de datos.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar ventana de compartir"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="share-summary-box">
          <strong>{board.name}</strong>
          <span>
            {beadCount} {beadCount === 1 ? 'cuenta' : 'cuentas'} · {BEAD_SIZE_LABELS[beadSize].name}{' '}
            · {activePalette.name} · {shareUrl.length.toLocaleString('es-ES')} caracteres
          </span>
        </div>

        {beadCount === 0 && (
          <p className="share-hint">
            La placa está vacía ahora mismo; el enlace compartirá esta configuración de placa lista
            para dibujar.
          </p>
        )}

        {isVeryLong && (
          <div className="share-warning" role="alert">
            Este diseño es muy grande ({shareUrl.length.toLocaleString('es-ES')} caracteres).
            Algunas apps de mensajería pueden recortar enlaces tan largos.
          </div>
        )}

        {copyError && (
          <div className="import-error" role="alert">
            {copyError}
          </div>
        )}

        <div className="share-url-row">
          <input
            ref={inputRef}
            type="text"
            readOnly
            className="search-input share-url-input"
            aria-label="Enlace para compartir el diseño"
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn btn-primary" onClick={() => void handleCopy()}>
            {copied ? '✓ Copiado' : 'Copiar enlace'}
          </button>
        </div>

        <div className="modal-actions">
          {canNativeShare && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleNativeShare()}
            >
              Enviar enlace...
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
