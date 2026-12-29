import { useEffect, useRef, useState } from 'react';
import { useEditorStore, useTracingStore } from '../../store';

interface TracingImageModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function loadImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (width <= 0 || height <= 0) {
        reject(new Error('La imagen parece estar vacía.'));
        return;
      }
      resolve({ width, height });
    };
    img.onerror = () =>
      reject(
        new Error(
          'No se pudo cargar la imagen desde esa URL. Comprueba el enlace o descárgala y súbela desde tu dispositivo.',
        ),
      );
    img.src = src;
  });
}

function labelFromUrl(urlString: string): string {
  try {
    const u = new URL(urlString);
    const segment = u.pathname.split('/').filter(Boolean).pop();
    return segment ? decodeURIComponent(segment) : u.hostname;
  } catch {
    return 'Imagen externa';
  }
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    setIsLoading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const { width, height } = await loadImageDimensions(dataUrl);
      setImage(
        {
          src: dataUrl,
          label: file.name,
          naturalWidth: width,
          naturalHeight: height,
        },
        board.bounds,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlValue.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('Introduce una URL válida que empiece por http:// o https://');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const { width, height } = await loadImageDimensions(trimmed);
      setImage(
        {
          src: trimmed,
          label: labelFromUrl(trimmed),
          naturalWidth: width,
          naturalHeight: height,
        },
        board.bounds,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen desde esa URL.');
    } finally {
      setIsLoading(false);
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
              Coloca cualquier dibujo detrás de la placa, ajústalo con zoom y pon los abalorios
              encima a mano.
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
            PNG · JPG · WebP · GIF
          </div>
          <h3>Sube una imagen desde tu dispositivo</h3>
          <p>Arrástrala aquí o selecciónala. Se mantiene 100 % en tu navegador.</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isLoading ? 'Cargando...' : 'Elegir archivo'}
          </button>
        </div>

        <div className="tracing-divider" role="separator">
          <span>o cargar desde una URL de internet</span>
        </div>

        <form className="tracing-url-form" onSubmit={(e) => void handleUrlSubmit(e)}>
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
