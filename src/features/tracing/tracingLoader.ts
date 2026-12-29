export interface LoadedTracingAsset {
  readonly src: string;
  readonly label: string;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageDimensions(src: string): Promise<{ width: number; height: number }> {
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
          'No se pudo cargar la imagen. Comprueba el enlace o descárgala y súbela desde tu dispositivo.',
        ),
      );
    img.src = src;
  });
}

export function labelFromUrl(urlString: string): string {
  try {
    const u = new URL(urlString);
    const segment = u.pathname.split('/').filter(Boolean).pop();
    return segment ? decodeURIComponent(segment) : u.hostname;
  } catch {
    return 'Imagen externa';
  }
}

export async function loadTracingAssetFromBlob(
  blob: Blob,
  label = 'Imagen pegada',
): Promise<LoadedTracingAsset> {
  const dataUrl = await readFileAsDataUrl(blob);
  const { width, height } = await loadImageDimensions(dataUrl);
  return {
    src: dataUrl,
    label,
    naturalWidth: width,
    naturalHeight: height,
  };
}

export async function loadTracingAssetFromUrl(urlString: string): Promise<LoadedTracingAsset> {
  const trimmed = urlString.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Introduce una URL válida que empiece por http:// o https://');
  }
  const { width, height } = await loadImageDimensions(trimmed);
  return {
    src: trimmed,
    label: labelFromUrl(trimmed),
    naturalWidth: width,
    naturalHeight: height,
  };
}

/**
 * Extrae una imagen (`File`/`Blob`) o una URL de imagen de un `DataTransfer` de evento `paste`.
 */
export function extractClipboardImage(
  clipboardData: DataTransfer | null,
): { kind: 'file'; file: File } | { kind: 'url'; url: string } | null {
  if (!clipboardData) return null;

  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) return { kind: 'file', file };
      }
    }
  }

  if (clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file.type.startsWith('image/')) {
        return { kind: 'file', file };
      }
    }
  }

  const text = clipboardData.getData('text/plain').trim();
  if (/^https?:\/\/\S+$/i.test(text)) {
    return { kind: 'url', url: text };
  }

  return null;
}

/**
 * Lee una imagen (o URL de imagen) del portapapeles del sistema mediante la Async Clipboard API.
 */
export async function readTracingAssetFromClipboard(): Promise<LoadedTracingAsset> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    throw new Error('Tu navegador no permite leer el portapapeles. Prueba pulsando Ctrl+V.');
  }

  if (typeof navigator.clipboard.read === 'function') {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imageType = item.types.find((t) => t.startsWith('image/'));
      if (imageType) {
        const blob = await item.getType(imageType);
        return loadTracingAssetFromBlob(blob, 'Imagen pegada');
      }
    }
    for (const item of items) {
      if (item.types.includes('text/plain')) {
        const blob = await item.getType('text/plain');
        const text = (await blob.text()).trim();
        if (/^https?:\/\/\S+$/i.test(text)) {
          return loadTracingAssetFromUrl(text);
        }
      }
    }
  } else if (typeof navigator.clipboard.readText === 'function') {
    const text = (await navigator.clipboard.readText()).trim();
    if (/^https?:\/\/\S+$/i.test(text)) {
      return loadTracingAssetFromUrl(text);
    }
  }

  throw new Error(
    'No se encontró ninguna imagen en el portapapeles. Copia una imagen primero o usa Ctrl+V.',
  );
}
