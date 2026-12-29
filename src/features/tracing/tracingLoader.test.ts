import { describe, expect, it } from 'vitest';
import { extractClipboardImage, labelFromUrl } from './tracingLoader';

describe('features/tracing/tracingLoader — pegado de imágenes del portapapeles', () => {
  it('extrae archivos de imagen desde clipboardData.items o clipboardData.files', () => {
    const fakeFile = new File(['abc'], 'captura.png', { type: 'image/png' });
    const fakeClipboard = {
      items: [
        {
          type: 'image/png',
          getAsFile: () => fakeFile,
        },
      ],
      files: [],
      getData: () => '',
    } as unknown as DataTransfer;

    const result = extractClipboardImage(fakeClipboard);
    expect(result).toEqual({ kind: 'file', file: fakeFile });
  });

  it('detecta URLs http(s) pegadas cuando no hay binario de imagen', () => {
    const fakeClipboard = {
      items: [],
      files: [],
      getData: () => 'https://example.com/dibujos/estrella.png',
    } as unknown as DataTransfer;

    const result = extractClipboardImage(fakeClipboard);
    expect(result).toEqual({ kind: 'url', url: 'https://example.com/dibujos/estrella.png' });
    expect(labelFromUrl('https://example.com/dibujos/estrella.png')).toBe('estrella.png');
  });

  it('devuelve null si el portapapeles solo contiene texto normal', () => {
    const fakeClipboard = {
      items: [],
      files: [],
      getData: () => 'hola mundo',
    } as unknown as DataTransfer;

    expect(extractClipboardImage(fakeClipboard)).toBeNull();
  });
});
