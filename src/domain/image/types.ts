export interface RgbaImageData {
  readonly width: number;
  readonly height: number;
  /** Buffer RGBA plano de longitud width * height * 4. */
  readonly data: Uint8ClampedArray;
}

export type SamplingMode = 'smart' | 'area' | 'nearest';

export type BackgroundRemovalMode = 'alpha' | 'auto-corners' | 'color';

export interface ImageConversionOptions {
  /** Ancho máximo en cuentas sobre la placa (por defecto encaja en la base). */
  readonly targetWidth?: number;
  /** Alto máximo en cuentas sobre la placa (por defecto encaja en la base). */
  readonly targetHeight?: number;
  /** Mantener la relación de aspecto original de la imagen. Por defecto true. */
  readonly preserveAspectRatio?: boolean;
  /** Zoom de recorte/encuadre (>= 1.0). Por defecto 1.0. */
  readonly cropZoom?: number;
  /** Desplazamiento horizontal del encuadre en [-1, 1]. Por defecto 0. */
  readonly cropOffsetX?: number;
  /** Desplazamiento vertical del encuadre en [-1, 1]. Por defecto 0. */
  readonly cropOffsetY?: number;
  /** Modo de muestreo: 'smart' preserva ojos y contornos, 'area' promedia fotos, 'nearest' pixel art exacto. */
  readonly samplingMode?: SamplingMode;
  /** Recorta automáticamente márgenes vacíos (transparentes o del color de fondo) antes de encajar. Por defecto false. */
  readonly autoTrim?: boolean;
  /** Elimina pequeñas cuentas de ruido aisladas de bajo contraste tras el mapeo. Por defecto false. */
  readonly cleanupIsolated?: boolean;
  /** Brillo en [-100, 100]. Por defecto 0. */
  readonly brightness?: number;
  /** Contraste en [-100, 100]. Por defecto 0. */
  readonly contrast?: number;
  /** Saturación en [-100, 100]. Por defecto 0. */
  readonly saturation?: number;
  /** Eliminación de fondo: solo alfa, detección automática desde bordes o color elegido. */
  readonly backgroundMode?: BackgroundRemovalMode;
  /** Color HEX de fondo a eliminar cuando backgroundMode === 'color'. */
  readonly backgroundColorHex?: string;
  /** Tolerancia perceptual Delta E 2000 (0..60) para quitar fondo. Por defecto 18. */
  readonly backgroundTolerance?: number;
  /** Umbral de opacidad alfa (0..255) por debajo del cual el pivote queda vacío. */
  readonly alphaThreshold?: number;
  /** Límite opcional de número máximo de colores distintos (0 o undefined = sin límite). */
  readonly maxColors?: number;
  /** Intensidad de dithering Floyd-Steinberg en [0, 1]. Por defecto 0 (desactivado). */
  readonly ditheringStrength?: number;
}

export interface ImageConversionResult {
  readonly beads: Record<string, string>;
  readonly totalBeads: number;
  readonly usedColorIds: readonly string[];
  readonly detectedBackgroundHex: string | null;
}
