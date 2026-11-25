// SPDX-License-Identifier: GPL-3.0-only
// Android back closes the top sheet first (docs/architecture.md 10.8 rule 7). A sheet or dialog
// that is not an Ionic overlay registers its close action while it is open; the platform runs the
// newest handler first, so a sheet opened over the add flow closes before the flow steps back.
import { useEffect, useRef } from 'react';
import { useOptionalServices } from './useServices';

export function useBackClose(open: boolean, close: () => void): void {
  const platform = useOptionalServices()?.platform;
  const latest = useRef(close);
  latest.current = close;
  useEffect(
    () =>
      open && platform
        ? platform.onBackButton(() => {
            latest.current();
            return true;
          })
        : undefined,
    [open, platform],
  );
}
