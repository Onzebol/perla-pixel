# Especificación Funcional y Técnica — Perla Pixel

Este documento recopila todas las decisiones iniciales de diseño, geometría de bases, paletas de color y arquitectura para **Perla Pixel**.

---

## 1. Contexto y visión

**Perla Pixel** es una aplicación web pensada tanto para niños (acompañados o autónomos con una interfaz clara y táctil/ratón) como para adultos aficionados al _pixel art_ con **abalorios termofusibles** (Hama Beads, IKEA Pyssla, Perler Beads).

Principios de diseño:

- **100 % cliente (privacidad y coste cero):** todo el procesado (edición, colorimetría CIELAB, redimensionado de imágenes, exportación) ocurre en el navegador.
- **Fidelidad física:** las placas y tamaños corresponden a bases comerciales reales para que lo diseñado en pantalla se pueda montar en la mesa sin sorpresas.
- **Flujo incremental:** empezar dominando el editor manual con bases reales, después enriquecer la gestión de colores y por último conectar el conversor de imágenes al mismo lienzo editable.

---

## 2. Geometría de bases (placas) y modelo de datos

En los abalorios termofusibles existen **tres geometrías fundamentales de rejilla** y **siluetas recortadas** sobre ellas. Conviene abstraer el concepto de **base (`BoardSpec`)** como un conjunto finito de **pivotes (`Pin`)**, cada uno con:

- `id: string` (clave estable, ej. `"c,r"` o `"ring,idx"`)
- `x: number`, `y: number` (posición física normalizada en unidades de diámetro de cuenta, donde `1.0 = 1 beadSizeMm`)
- `neighbors: string[]` (pivotes adyacentes, para herramientas como cubo de relleno o simetría)
- Metadatos opcionales de coordenadas (`col`, `row`, `plateX`, `plateY`, `ring`, etc.)

Con esta abstracción, el **motor de renderizado**, el **estado del dibujo** (`Map<PinId, ColorId>`), el **contador de abalorios**, el **deshacer/rehacer** y la **impresión 1:1** funcionan de forma uniforme para cualquier tipo de placa.

### 2.1 Tamaños físicos de abalorio (`BeadSize`)

| Tipo                 | Diámetro / paso entre pivotes | Uso habitual                                            |
| :------------------- | :---------------------------: | :------------------------------------------------------ |
| `midi` (por defecto) |           `5,0 mm`            | Estándar infantil y juvenil (Hama Midi, Pyssla, Perler) |
| `mini`               |           `2,5 mm`            | Alta resolución / detalle fino                          |
| `maxi`               |           `10,0 mm`           | Niños pequeños (3+ años)                                |

### 2.2 Catálogo de bases

#### A. Rejilla cuadrada (`square`)

Pivotes en `(col, row)` con paso `(1, 1)`.

- **Cuadrada pequeña** (Hama nº 321): `14 × 14` = `196` pivotes (~7,5 × 7,5 cm en Midi).
- **Cuadrada estándar / grande** (Hama nº 234): `29 × 29` = `841` pivotes (~14,5 × 14,5 cm en Midi).
- **Multi-placa encajable**: `platesX × platesY` placas de `29 × 29` (ej. `2×1` = `58×29`, `2×2` = `58×58`, `3×2` = `87×58`). El lienzo dibuja líneas guía destacadas cada 29 pivotes para indicar los límites físicos de cada placa.
- **Rectangular personalizada**: `width × height` configurable (ej. de `5` a `150` pivotes por lado).

#### B. Rejilla hexagonal (`hex`)

Pivotes en coordenadas axiales `(q, r)` formando un hexágono regular de radio `R` (número de pivotes por lado):

- Total de pivotes: $N(R) = 1 + 3 \cdot R \cdot (R - 1)$.
- Posición física normalizada (orientación _pointy-top_ o _flat-top_, filas desplazadas media cuenta con paso vertical $\frac{\sqrt{3}}{2}$).
- **Hexágono pequeño:** `R = 8` → `169` pivotes (~8 cm).
- **Hexágono mediano:** `R = 13` → `469` pivotes (~12 cm).
- **Hexágono grande** (Hama nº 276): `R = 16` → `721` pivotes (~16,5 × 14,5 cm).

#### C. Rejilla circular (`circle`)

Pivotes organizados en anillos concéntricos alrededor de un pivote central `(0, 0)`:

- Anillo `k = 0`: 1 pivote central.
- Anillo `k >= 1`: radio `k`, con `6·k` pivotes repartidos uniformemente en la circunferencia (aprox. igual separación física de 1 cuenta entre vecinos).
- **Círculo pequeño:** 7 anillos alrededor del centro (`1 + 6·(1+2+...+7) = 169` pivotes, ~8 cm).
- **Círculo grande:** 14 anillos alrededor del centro (`1 + 6·(1+...+14) = 631` pivotes, ~15 cm — prácticamente idéntico a los ~630 pivotes de la placa Hama Midi circular grande).

#### D. Siluetas temáticas (`shaped`)

Máscaras sobre rejilla cuadrada o hexagonal que conservan únicamente los pivotes dentro de la forma física:

- **Corazón pequeño** (Hama nº 236 · ~121 pivotes) y **Corazón grande** (Hama nº 327 · ~280+ pivotes).
- **Estrella pequeña** (~181 pivotes) y **Estrella grande** (~200+ pivotes).

---

## 3. Fases de desarrollo

### Fase 1 — Bases y editor de dibujo a mano

- Modelo de dominio puro (`src/domain/boards/`) para generar cualquier placa y resolver _hit-testing_ (coordenada de pantalla → pivote más cercano).
- Selector de base al iniciar o cambiar de placa (con confirmación o recorte/centrado si ya hay dibujo).
- Lienzo HTML5 Canvas de alto rendimiento (DPR/Retina aware) con:
  - Modos de visualización: **Abalorios realistas** (anillo con agujero central, brillo/sombra sutil), **Planchado** (cuentas fusionadas con agujero pequeño), **Plano / Cuadrícula** y **Símbolos/códigos de color** (muy útil para daltonismo e impresión).
  - Indicador de pivotes vacíos y guías de unión entre placas en modo multi-placa.
  - Zoom suave (rueda / botones / _fit to screen_) y desplazamiento (_pan_ con barra espaciadora o botón central/arrastre).
- Herramientas de edición:
  - **Lápiz** (clic y arrastre continuo interpolado para no dejar huecos al mover rápido).
  - **Borrador** (clic derecho rápido o herramienta dedicada).
  - **Cubo de relleno** (_flood fill_ usando los `neighbors` del grafo de pivotes, por lo que funciona igual en cuadrada, hexagonal y circular).
  - **Cuentagotas** (tomar el color de un pivote ya pintado).
  - **Línea / Rectángulo / Círculo** (trazo con vista previa antes de soltar).
  - **Simetría** en vivo (espejo horizontal, vertical o ambos).
  - **Deshacer / Rehacer** (_undo/redo_ con historial de comandos/instantáneas eficiente).
- Paleta básica inicial integrada para poder dibujar desde el primer día antes de completar la Fase 2.

### Fase 2 — Gamas de colores e inventario

- Catálogos de colores reales calibrados (HEX + código oficial + nombre en español/inglés + acabado: sólido, translúcido, fluorescente, perlado/brilla en la oscuridad):
  - **Hama Midi** (catálogo completo ~50–60 colores estándar con códigos `01`..`77`).
  - **IKEA Pyssla** (gama de botes clásicos y tonos pastel).
  - **Perler Beads** (colores principales).
- **Paletas personalizadas:** crear/editar combinaciones propias.
- **"Mis colores disponibles" (inventario en casa):** activar/desactivar colores individuales o presets por bote comercial (ej. bote de 10 colores básicos, bote de 7000 cuentas) para que tanto el editor como el conversor de imágenes usen solo los abalorios que realmente tienes.
- **Panel contador de abalorios:**
  - Lista ordenada por cantidad (o por código) con muestra visual del color, código y número de cuentas.
  - Al pasar el ratón o pulsar un color en la lista, **resaltar en el lienzo** dónde van esas cuentas (facilita muchísimo que los niños monten el patrón color a color).
  - Total de abalorios y porcentaje de ocupación de la placa.

### Fase 3 — Conversor de imagen a abalorios

- Carga de imagen local (`PNG`, `JPG`, `WebP`, `GIF` estático) mediante selector o _drag & drop_.
- **Control de tamaño para usar menos abalorios:**
  - Ajustar a la base seleccionada (cuadrada, multi-placa, hexagonal, circular, silueta) o definir directamente un ancho/alto menor en cuentas manteniendo proporción.
  - Vista previa instantánea del número total de abalorios resultantes.
- **Preprocesado interactivo:**
  - Recorte y encuadre (zoom/posición sobre la placa).
  - Ajuste de brillo, contraste y saturación.
  - Eliminación / ignorado de fondo (transparencia alfa + varita/tolerancia para quitar fondo uniforme blanco o de un color elegido).
  - Modo de muestreo: _Área/Promedio_ (mejor para fotos) vs. _Vecino más cercano_ (mejor para sprites / pixel art).
- **Mapeo de color perceptual:**
  - Conversión sRGB → **CIELAB** y distancia **CIEDE2000 (Delta E)** contra los colores activos de la paleta seleccionada.
  - Opción de **limitar el nº máximo de colores** (cuantización inteligente para evitar abalorios sueltos de colores raros y reducir el esfuerzo de montaje).
  - **Dithering** (Floyd-Steinberg) opcional con intensidad regulable (idealmente desactivado por defecto para diseños infantiles limpios, activable para fotos).
- **Transferencia al editor manual:** botón para aplicar el resultado al lienzo principal y retocar a mano píxeles sueltos o bordes.

### Fase 4 — Persistencia, exportación e impresión a escala 1:1

- **Guardado automático y galería local** (IndexedDB / LocalStorage) para mantener varios diseños sin perder trabajo al cerrar el navegador.
- **Exportar / Importar archivo de proyecto** (`.perlapixel` en JSON versionado) para compartir o hacer copias de seguridad.
- **Exportación a PNG:** en modo abalorio realista o plantilla con cuadrícula y leyenda de colores.
- **Plantilla imprimible a escala real 1:1 (PDF / impresión CSS en `mm`):**
  - Cada pivote se imprime exactamente a `5 mm` (Midi), `2,5 mm` (Mini) o `10 mm` (Maxi), con una regla de calibración de `5 cm` en el margen para verificar que la impresora no aplicó escalado.
  - División automática en páginas A4 si el diseño multi-placa supera el área imprimible, con marcas de alineación.
  - Opciones: imprimir con color, con símbolos por color y tabla de recuento de abalorios.

---

## 4. Estructura de carpetas propuesta

```text
src/
├── domain/          # Lógica pura sin React (testeable con Vitest)
│   ├── boards/      # Generadores de placas (square, hex, circle, shaped) y hit-testing
│   ├── color/       # Paletas reales, conversión sRGB <-> CIELAB, Delta E 2000, dithering
│   ├── image/       # Redimensionado, recorte, eliminación de fondo, cuantización
│   └── project/     # Tipos de proyecto, serialización JSON y migraciones
├── store/           # Stores Zustand (proyecto, editor, historial undo/redo, paletas)
├── canvas/          # Renderizado HTML5 Canvas de abalorios, rejillas, overlays y exportación PNG
├── features/        # Componentes de UI por funcionalidad
│   ├── board-picker/
│   ├── editor/
│   ├── palette/
│   ├── image-import/
│   └── export-print/
└── test/            # Configuración de Vitest y utilidades de test
```
