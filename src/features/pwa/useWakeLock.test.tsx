import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useWakeLock } from './useWakeLock';

function WakeLockHarness() {
  useWakeLock(true);
  return null;
}

describe('features/pwa/useWakeLock', () => {
  it('solicita Screen Wake Lock al montarse y lo libera al desmontarse', async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockResolvedValue({ released: false, release });

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    });

    const { unmount } = render(<WakeLockHarness />);
    await Promise.resolve();

    expect(request).toHaveBeenCalledWith('screen');
    unmount();
    expect(release).toHaveBeenCalledTimes(1);
  });
});
