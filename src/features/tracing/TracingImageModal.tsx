import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore, useTracingStore } from '../../store';
import {
  extractClipboardImage,
  loadTracingAssetFromBlob,
  loadTracingAssetFromUrl,
  readTracingAssetFromClipboard,
} from './tracingLoader';

interface TracingImageModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function TracingImageModal({ open, onClose }: TracingImageModalProps) {
  if (!open) return null;
  return <TracingImageDialog onClose={onClose} />;
}

function TracingImageDialog({ onClose }: { readonly onClose: () => void }) {
  const board = useEditorStore((s) => s.board);
  const currentImage = useTracingStore((s) => s.image);
  const setImage = useTracingStore((s) => s.setImage);
  const clearImage = useTracingStore((s) => s.clearImage);

  const [urlValue, setUrlValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setError(null);
      setIsLoading(true);
      try {
        const asset = await loadTracingAssetFromBlob(file, file.name || 'Imagen pegada');
        setImage(asset, board.bounds);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
      } finally {
        setIsLoading(false);
      }
    },
    [board.bounds, onClose, setImage],
  );

  const handleLoadUrl = useCallback(
    async (rawUrl: string) => {
      setError(null);
      setIsLoading(true);
      try {
        const asset = await loadTracingAssetFromUrl(rawUrl);
        setImage(asset, board.bounds);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen desde esa URL.');
      } finally {
        setIsLoading(false);
      }
    },
    [board.bounds, onClose, setImage],
  );

  const handlePasteButton = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const asset = await readTracingAssetFromClipboard();
      setImage(asset, board.bounds);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo leer el portapapeles. Prueba pulsando Ctrl+V.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target;
      const isTextInput =
        target instanceof HTMLInputElement && (target.type === 'url' || target.type === 'text');

      const extracted = extractClipboardImage(e.clipboardData);
      if (!extracted) return;

      if (extracted.kind === 'file') {
        e.preventDefault();
        void handleFile(extracted.file);
      } else if (extracted.kind === 'url' && !isTextInput) {
        e.preventDefault();
        setUrlValue(extracted.url);
        void handleLoadUrl(extracted.url);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [handleFile, handleLoadUrl, onClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card tracing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tracing-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="tracing-modal-title" className="modal-title">
              Imagen de fondo para calcar
            </h2>
            <p className="modal-subtitle">
              Sube un archivo, pega una imagen con <strong>Ctrl+V</strong> o introduce una URL para
              calcarla encima.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar selector de imagen de calco"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only-input"
          aria-label="Subir imagen local para calcar"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {error && (
          <div className="import-error" role="alert">
            {error}
          </div>
        )}

        <div
          className={`image-dropzone tracing-dropzone ${isDragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <div className="dropzone-badge" aria-hidden="true">
            PNG · JPG · WebP · GIF · Ctrl+V
          </div>
          <h3>Sube, arrastra o pega una imagen</h3>
          <p>
            Copia cualquier dibujo o captura de pantalla y pulsa <strong>Ctrl+V</strong> (o el botón
            de pegar).
          </p>
          <div className="tracing-dropzone-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isLoading ? 'Cargando...' : 'Elegir archivo'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isLoading}
              onClick={() => void handlePasteButton()}
            >
              Pegar del portapapeles
            </button>
          </div>
        </div>

        <div className="tracing-divider" role="separator">
          <span>o cargar desde una URL de internet</span>
        </div>

        <form
          className="tracing-url-form"
          onSubmit={(e) => {
            e.preventDefault();
            void handleLoadUrl(urlValue);
          }}
        >
          <input
            type="url"
            className="search-input"
            aria-label="URL de la imagen de calco"
            placeholder="https://ejemplo.com/dibujo.png"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            disabled={isLoading}
          />
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={isLoading || !urlValue.trim()}
          >
            Cargar URL
          </button>
        </form>

        <div className="modal-actions">
          {currentImage && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                clearImage();
                onClose();
              }}
            >
              Quitar imagen actual
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
