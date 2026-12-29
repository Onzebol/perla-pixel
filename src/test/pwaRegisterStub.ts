import { useState } from 'react';
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';

export function useRegisterSW(_options?: RegisterSWOptions) {
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);

  return {
    offlineReady: [offlineReady, setOfflineReady] as [
      boolean,
      React.Dispatch<React.SetStateAction<boolean>>,
    ],
    needRefresh: [needRefresh, setNeedRefresh] as [
      boolean,
      React.Dispatch<React.SetStateAction<boolean>>,
    ],
    updateServiceWorker: async (_reloadPage?: boolean) => {},
  };
}
