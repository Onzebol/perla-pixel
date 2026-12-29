import './App.css';

export function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="bead-mark" aria-hidden="true" />
        <div>
          <h1>Perla Pixel</h1>
          <p className="subtitle">
            Diseñador web de patrones para abalorios termofusibles (Hama Beads, Pyssla, Perler).
          </p>
        </div>
      </header>

      <section className="roadmap-card" aria-label="Fases planificadas">
        <h2>Hoja de ruta</h2>
        <ol>
          <li>
            <strong>Fase 1 — Bases y editor a mano:</strong> placas cuadradas, hexagonales,
            circulares y formas especiales con herramientas de dibujo interactivas.
          </li>
          <li>
            <strong>Fase 2 — Gamas de colores:</strong> paletas reales (Hama Midi, Pyssla, Perler),
            gestión de colores disponibles en casa y contador automático de cuentas.
          </li>
          <li>
            <strong>Fase 3 — Imagen a abalorios:</strong> carga, recorte, redimensionado para usar
            menos abalorios y conversión perceptual (CIELAB) con retoque manual.
          </li>
          <li>
            <strong>Fase 4 — Guardado e impresión 1:1:</strong> exportación PNG/JSON e impresión a
            escala real en milímetros para colocar la placa transparente encima.
          </li>
        </ol>
      </section>
    </main>
  );
}
