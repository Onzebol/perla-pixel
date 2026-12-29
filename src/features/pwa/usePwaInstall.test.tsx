import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { usePwaInstall, type BeforeInstallPromptEvent } from './usePwaInstall';

function InstallTestHarness() {
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  return (
    <div>
      <span data-testid="status">{isInstalled ? 'installed' : canInstall ? 'ready' : 'idle'}</span>
      {canInstall && (
        <button type="button" onClick={() => void promptInstall()}>
          Instalar app
        </button>
      )}
    </div>
  );
}

describe('features/pwa/usePwaInstall', () => {
  it('captura beforeinstallprompt, permite lanzar la instalación y actualiza el estado al aceptar', async () => {
    const user = userEvent.setup();
    render(<InstallTestHarness />);

    expect(screen.getByTestId('status')).toHaveTextContent('idle');

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const fakeEvent = new Event('beforeinstallprompt') as BeforeInstallPromptEvent;
    Object.defineProperty(fakeEvent, 'prompt', { value: promptMock });
    Object.defineProperty(fakeEvent, 'userChoice', {
      value: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    });

    act(() => {
      window.dispatchEvent(fakeEvent);
    });

    expect(screen.getByTestId('status')).toHaveTextContent('ready');

    await user.click(screen.getByRole('button', { name: 'Instalar app' }));
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('status')).toHaveTextContent('installed');
  });
});
