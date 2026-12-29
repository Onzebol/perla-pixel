# Perla Pixel

Aplicación web 100 % en cliente para crear patrones de **abalorios termofusibles** (los clásicos abalorios que se planchan: **Hama Beads**, **IKEA Pyssla**, **Perler Beads**), tanto dibujando a mano sobre bases reales como convirtiendo y redimensionando imágenes para usar menos abalorios.

Toda la lógica funciona en el navegador sin necesidad de backend: las imágenes nunca salen del dispositivo del usuario.

---

## Objetivos del proyecto

1. **Dibujar a mano sobre placas reales** con distintas geometrías y dimensiones (cuadradas, multi-placa encajable, hexagonales, circulares y siluetas como corazón o estrella).
2. **Definir y gestionar gamas de colores reales** (Hama Midi, IKEA Pyssla, Perler y paletas personalizadas), indicando qué colores tienes disponibles en casa y contando cuántas cuentas necesita cada diseño.
3. **Convertir imágenes en patrones de abalorios** con redimensionado flexible para ajustar el número de cuentas, recorte, ajustes de imagen y mapeo perceptual de color (CIELAB / Delta E), pudiendo retocar después píxel a píxel.
4. **Guardar, compartir e imprimir plantillas a escala real 1:1** (5 mm por cuenta en Hama Midi) para colocar la placa transparente directamente encima del papel.

> Consulta la especificación funcional y técnica completa en [docs/SPEC.md](./docs/SPEC.md).

---

## Tipos de bases y dimensiones soportadas (referencia Hama Midi — 5 mm/cuenta)

| Geometría     | Base                                  | Dimensiones / Pivotes                 | Tamaño físico aprox.    |
| :------------ | :------------------------------------ | :------------------------------------ | :---------------------- |
| **Cuadrada**  | Pequeña (Hama nº 321)                 | `14 × 14` (196 pivotes)               | ~7,5 × 7,5 cm           |
| **Cuadrada**  | Estándar / Grande (Hama nº 234)       | `29 × 29` (841 pivotes)               | ~14,5 × 14,5 cm         |
| **Cuadrada**  | Multi-placa encajable (`N × M`)       | `29·N × 29·M` (ej. `2×2` = `58×58`)   | Múltiplos de 14,5 cm    |
| **Cuadrada**  | Personalizada                         | `W × H` libre                         | Variable                |
| **Hexagonal** | Pequeña                               | Radio 8 (`169` pivotes)               | ~8 cm                   |
| **Hexagonal** | Mediana                               | Radio 13 (`469` pivotes)              | ~12 cm                  |
| **Hexagonal** | Grande (Hama nº 276)                  | Radio 16 (`721` pivotes)              | ~16,5 × 14,5 cm         |
| **Circular**  | Pequeña                               | Anillos concéntricos (`169` pivotes)  | ~8 cm diámetro          |
| **Circular**  | Grande                                | Anillos concéntricos (~`630` pivotes) | ~15 cm diámetro         |
| **Siluetas**  | Corazón (peq. nº 236 / grande nº 327) | `121` / ~`280` pivotes                | ~8,5×7,5 / 17,5×15,5 cm |
| **Siluetas**  | Estrella (peq. / grande)              | ~`181` / ~`200+` pivotes              | ~10×9 / 16,5×14 cm      |

Tamaños físicos de abalorio contemplados para impresión 1:1:

- **Midi (estándar):** `5,0 mm`
- **Mini:** `2,5 mm`
- **Maxi:** `10,0 mm`

---

## Hoja de ruta

El desarrollo está organizado en **4 fases** y rastreado mediante las _Issues_ de este repositorio:

- **Fase 1 — Bases y editor de dibujo a mano:** modelo de geometrías de bases, selector de placas/dimensiones, lienzo Canvas interactivo con vista realista de abalorios y herramientas de dibujo (lápiz, goma, relleno, línea, cuentagotas, simetría, zoom/pan, deshacer/rehacer).
- **Fase 2 — Gamas de colores y contador:** catálogos calibrados (Hama Midi, Pyssla, Perler), selector de colores disponibles en casa, paletas personalizadas y contador de abalorios por color en tiempo real.
- **Fase 3 — Imagen a abalorios:** importación de imagen, recorte, redimensionado para reducir abalorios, ajustes previos (brillo/contraste/saturación/quitar fondo), mapeo perceptual CIELAB (Delta E 2000), _dithering_ opcional y paso directo al editor manual.
- **Fase 4 — Persistencia, exportación e impresión 1:1:** proyectos guardados localmente, importación/exportación `.perlapixel` (JSON), exportación PNG y generación de plantilla imprimible a escala real en milímetros (con división automática en páginas para multi-placa).

---

## Stack tecnológico

- **React 19** + **TypeScript** + **Vite 8**
- **Zustand** para gestión de estado (editor, historial, paletas, proyecto activo)
- **HTML5 Canvas** para renderizado fluido de placas, abalorios y herramientas de edición
- **Vitest** + **Testing Library** para tests unitarios y de componentes
- **ESLint** + **Prettier** para calidad y formato de código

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
