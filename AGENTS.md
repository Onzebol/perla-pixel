# Perla Pixel — Instrucciones para agentes

Aplicación web 100 % cliente (**React 19 + TypeScript + Vite 8 + Zustand**) para diseñar patrones de abalorios termofusibles (**Hama Beads**, **IKEA Pyssla**, **Perler Beads**) a mano o a partir de imágenes redimensionadas.

Toda la especificación funcional, geometría de placas y hoja de ruta está en [`docs/SPEC.md`](./docs/SPEC.md) y en las issues de GitHub del repositorio.

---

## Modo de trabajo y autonomía

- **No preguntes innecesariamente:** ante decisiones técnicas, de diseño visual, nombres internos, estructura de archivos o detalles menores de UX, elige la opción más limpia y coherente con `docs/SPEC.md` y sigue adelante.
- **Consulta `docs/SPEC.md` y las issues abiertas** antes de preguntar al usuario: la mayoría de requisitos, dimensiones de bases y fases ya están definidos ahí.
- **Pregunta solo si hay un bloqueo real** (ambigüedad de producto importante con varias opciones incompatibles, o acciones destructivas/irreversibles como borrar datos o reescribir historial remoto).
- **Ejecuta cambios de principio a fin:** implementa, añade/actualiza tests unitarios, ejecuta la verificación completa (`npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`) y corrige cualquier fallo antes de responder.
- **Idioma:** interfaz de usuario, documentación, mensajes de commit y respuestas al usuario en **español**. Identificadores de código y tipos en inglés técnico claro.

---

## Comandos

- `npm run dev` — servidor de desarrollo Vite
- `npm run build` — comprobación de tipos (`tsc -b`) y build de producción en `dist/`
- `npm test` — tests con Vitest (una pasada); `npm run test:watch` en modo watch
- `npm run typecheck` — verificación de tipos TypeScript (`tsc -b`)
- `npm run lint` — ESLint
- `npm run format` / `npm run format:check` — Prettier

---

## Arquitectura y convenciones

- **`src/domain/`**: lógica pura sin React ni DOM (`boards/`, `color/`, `image/`, `project/`). Toda la geometría de placas, colorimetría CIELAB y algoritmos de imagen viven aquí y llevan **tests unitarios con Vitest** (preferiblemente verificando fórmulas y casos límite con valores calculados a mano).
- **`src/store/`**: estado de la aplicación con **Zustand** (proyecto activo, herramienta seleccionada, historial deshacer/rehacer, paletas e inventario de colores).
- **`src/canvas/`**: renderizado HTML5 Canvas (DPR/Retina aware) de placas, abalorios realistas/planchados/planos, cuadrículas, guías multi-placa y exportación a PNG.
- **`src/features/`**: componentes de interfaz agrupados por funcionalidad (`board-picker/`, `editor/`, `palette/`, `image-import/`, `export-print/`).
- **Sin `alert` / `confirm` / `prompt`:** está prohibido por ESLint (`no-alert`). Usa diálogos propios dentro de la aplicación cuando haga falta confirmación.
- **Textos de interfaz:** en español, claros y accesibles para niños y adultos, usando _sentence case_ (sin mayúsculas sostenidas).
- **Privacidad y cliente puro:** nunca añadir llamadas a backends externos ni subir imágenes del usuario fuera del navegador.
- **Commits:** pequeños, claros y verificados al terminar cada issue o bloque lógico, referenciando el número de issue (`#N`) cuando corresponda.
