// SPDX-License-Identifier: GPL-3.0-only
// The screen stays on in the shop (docs/design/shopping-list.md SL 7): asked for when shop mode opens,
// released on leaving the mode, when the app goes to the background, and after 30 minutes without a
// touch (a phone left in a pocket must not drain); asked for again on resume and on the next touch.
// Returns whether the screen is held on now, so "Screen stays on" shows only when it is true.
import { useEffect, useState } from 'react';
import { useServices } from '../../hooks/useServices';

export const IDLE_RELEASE_MS = 30 * 60 * 1000;

export function useKeepAwake(active: boolean): boolean {
  const { platform } = useServices();
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    let held = false;
    let asking = false;
    let timer: number | undefined;
    const arm = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(release, IDLE_RELEASE_MS);
    };
    const request = async () => {
      if (asking) return;
      asking = true;
      const ok = await platform.keepAwake(true).catch(() => false);
      asking = false;
      if (!live) {
        if (ok) void platform.keepAwake(false);
        return;
      }
      held = ok;
      setAwake(ok);
      if (ok) arm();
    };
    function release() {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      held = false;
      setAwake(false);
      void platform.keepAwake(false).catch(() => false);
    }
    const touch = () => {
      if (held) arm();
      else if (document.visibilityState !== 'hidden') void request();
    };
    void request();
    const offPause = platform.onPause(release);
    const offResume = platform.onResume(() => void request());
    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('keydown', touch);
    return () => {
      live = false;
      offPause();
      offResume();
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      if (timer !== undefined) window.clearTimeout(timer);
      setAwake(false);
      void platform.keepAwake(false).catch(() => false);
    };
  }, [active, platform]);
  return awake;
}
