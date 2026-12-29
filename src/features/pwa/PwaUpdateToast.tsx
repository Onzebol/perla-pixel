import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { saveActiveAutosave } from '../../domain/project';
import { getActivePalette, useEditorStore, usePaletteStore, useProjectsStore } from '../../store';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export function PwaUpdateToast() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
    },
  });

  useEffect(() => {
    const checkForUpdates = () => {
      const registration = registrationRef.current;
      if (!registration) return;
      void registration.update().catch(() => {
        // Ignore transient offline errors when checking for updates
      });
    };

    const intervalId = window.setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!needRefresh && !offlineReady) {
    return null;
  }

  return (
    <div className="pwa-toast" role="status" aria-live="polite">
      {needRefresh ? (
        <>
          <div className="pwa-toast-copy">
            <strong>Nueva versión disponible</strong>
            <span>Actualiza para recibir las últimas mejoras de Perla Pixel.</span>
          </div>
          <div className="pwa-toast-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setNeedRefresh(false)}
            >
              Más tarde
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const editor = useEditorStore.getState();
                if (Object.keys(editor.beads).length > 0) {
                  const palette = getActivePalette(usePaletteStore.getState());
                  const proj = useProjectsStore.getState();
                  saveActiveAutosave({
                    id: proj.currentProjectId,
                    name: proj.currentProjectName,
                    createdAt: proj.currentCreatedAt,
                    updatedAt: new Date().toISOString(),
                    boardConfig: editor.boardConfig,
                    beadSize: editor.beadSize,
                    paletteId: palette.id,
                    ...(palette.isCustom ? { customPalette: palette } : {}),
                    beads: { ...editor.beads },
                  });
                }
                void updateServiceWorker(true);
              }}
            >
              Actualizar ahora
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="pwa-toast-copy">
            <strong>Lista sin conexión</strong>
            <span>Perla Pixel ya funciona incluso sin internet.</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setOfflineReady(false)}
          >
            Entendido
          </button>
        </>
      )}
    </div>
  );
}
