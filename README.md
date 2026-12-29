# Perla Pixel

Aplicación web 100 % cliente (**PWA instalable**) para diseñar patrones de **abalorios termofusibles** (**Hama Beads**, **IKEA Pyssla**, **Perler Beads**) sobre placas reales, a mano o calcando cualquier imagen, con guardado local, compartición por enlace/WhatsApp e impresión a escala real 1:1.

- **Aplicación en producción:** https://onzebol.github.io/perla-pixel/
- **Privacidad total:** todo se ejecuta en el navegador; tus diseños e imágenes nunca se suben a ningún servidor.

> Consulta la especificación funcional y técnica completa en [docs/SPEC.md](./docs/SPEC.md).

---

## Funcionalidades actuales

- **18 tipos de bases reales y tamaños Midi / Mini / Maxi:**
  - Cuadrada pequeña (`14×14`), **mediana (`21×21`)**, estándar (`29×29`), multi-placa encajable (hasta `6×6` con guías cada 29 pivotes) y personalizada (`5` a `150` por lado).
  - Hexagonal pequeña (`169`), mediana (`469`) y grande (`721`).
  - Circular concéntrica pequeña (`169`) y grande (`631`).
  - Siluetas con su contorno real: **Corazón** (169 pivotes reales + grande), Estrella pequeña y grande, **Flor de 7 pétalos** (130), **Gato** (189), **Conejo** (173) y **Poni / Caballo** (355).
  - Cálculo de medidas físicas en centímetros según tamaño de cuenta (**Midi 5 mm**, **Mini 2,5 mm**, **Maxi 10 mm**).
- **Editor táctil y de escritorio sobre HTML5 Canvas:**
  - Vistas **Realista** (abalorio con brillo y hueco), **Planchado** y **Plano**, **selector de color de fondo de la base** (_Blanca_, _Gris suave_, _Oscura_ y _Madera_, ideal para ver bien cuentas blancas o pastel), códigos/símbolos y **Guías 5×5 con coordenadas** en los bordes.
  - Herramientas: **Lápiz**, **Mover lienzo**, **Desplazar/centrar/voltear/rotar 90° el diseño completo**, **Texto pixelado (`Aa`)**, **Borrador**, **Bote de relleno**, **Cuentagotas inteligente**, **Línea**, **Rectángulo**, **Círculo**, **Simetría** (horizontal, vertical y 4 cuadrantes) e historial **Deshacer/Rehacer**.
  - **Detector de cuentas sueltas / piezas desconectadas** antes de planchar, zoom fluido con rueda o pellizco con 2 dedos y **Screen Wake Lock** para que la pantalla del móvil/tablet no se apague mientras montas cuentas.
- **Paletas reales, inventario en casa, sustitución de color y Modo montaje guiado:**
  - Catálogos calibrados **Hama Midi (60 colores)**, **IKEA Pyssla (18)** y **Perler (36)**, paletas personalizadas y re-mapeo perceptual **CIELAB / CIEDE2000** al cambiar de marca.
  - Filtro de colores disponibles en casa (incluye preset de maletín de 19 colores), **sustitución de un color completo en 1 clic**, contador interactivo y **Modo montaje guiado paso a paso** con checklist de colores, barra de progreso y botón _Hecho y siguiente_.
- **Conversor automático de imágenes a abalorios (CIELAB / CIEDE2000):**
  - Carga desde archivo local, arrastrando o pegando (`Ctrl+V`), con **auto-recorte inteligente de márgenes vacíos**, modo **Inteligente** (preserva ojos, contornos y detalles pequeños), selección de colores por **saliencia perceptual**, limpieza de motas de ruido y presets rápidos (_Dibujo / Emoji_, _Pixel art_, _Foto_).
- **Modo calco inteligente (imagen de fondo ajustable y persistente):**
  - Carga imagen desde archivo local, **pegando del portapapeles (`Ctrl+V` o botón)** o mediante URL, con **guardado local automático** para continuar otro día.
  - Arrastrar para posicionar, **zoom fino (10 % – 2000 %, pasos ±1 % / ±5 %, rueda suave y pellizco)**, **rotación fina (−180° a +180°, ±1°, ±90°, 0° y gesto con 2 dedos)**, opacidad, volteo horizontal, atajo rápido **`T`** para mostrar/ocultar el calco y **cuentagotas inteligente CIELAB** sobre la imagen de fondo.
- **Plantillas de ejemplo, guardado, compartición sin servidor e impresión 1:1:**
  - **35 plantillas de ejemplo** (cubriendo todas las bases de la app, con filtro rápido **`★ Mis placas`**) listas para abrir o modificar desde _Proyectos_, autoguardado automático (IndexedDB + copia síncrona en `localStorage`), galería local y archivos `.perlapixel`.
  - **Enlaces compartibles autocontenidos** (`#p=1.<base64url>` con compresión RLE, sin base de datos) y tarjeta con vista previa lista para **WhatsApp** (abre la PWA si está instalada).
  - Exportación a **PNG de alta resolución** con leyenda y **plantilla imprimible A4 a escala física real 1:1 en milímetros** con regla de calibración de 5 cm y división multi-hoja.

---

## Estado de las fases

- ✅ **Fase 1 — Bases y editor manual** (`#1`, `#2`, `#3`, `#4`) — Completada
- ✅ **Fase 2 — Gamas de colores, inventario y contador** (`#5`, `#6`) — Completada
- ✅ **Modo calco y enlaces compartibles** (`#11`, `#12`) — Completados
- ✅ **Fase 4 — Persistencia, `.perlapixel`, PNG e impresión 1:1** (`#9`, `#10`) — Completada
- ✅ **Fase 3 — Conversor automático de imágenes** (`#7`, `#8`) — Motor CIELAB mejorado (auto-recorte, preservación de detalles/ojos y saliencia) integrado en la barra superior + evaluador local en `tools/image-eval/`.

---

## Stack tecnológico

- **React 19** + **TypeScript** + **Vite 8** + **vite-plugin-pwa**
- **Zustand** para estado del editor, paletas, modo calco y proyectos
- **HTML5 Canvas** (DPR/Retina aware)
- **Vitest** + **Testing Library** · **ESLint** · **Prettier** · **GitHub Actions + GitHub Pages**

---

## Desarrollo local

```bash
npm install
npm run dev
```

### Scripts disponibles

| Comando                | Descripción                                                |
| :--------------------- | :--------------------------------------------------------- |
| `npm run dev`          | Inicia el servidor de desarrollo Vite                      |
| `npm run build`        | Comprueba tipos (`tsc -b`) y genera el build de producción |
| `npm run preview`      | Previsualiza el build de producción                        |
| `npm test`             | Ejecuta la suite de tests con Vitest                       |
| `npm run test:watch`   | Ejecuta Vitest en modo observación                         |
| `npm run typecheck`    | Verifica los tipos de TypeScript                           |
| `npm run lint`         | Ejecuta ESLint                                             |
| `npm run format`       | Formatea el código con Prettier                            |
| `npm run format:check` | Comprueba el formato sin modificar archivos                |
