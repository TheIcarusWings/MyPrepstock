// SPDX-License-Identifier: GPL-3.0-only
import { useSyncExternalStore } from 'react';
import { useServices } from './useServices';

/** Connectivity hint for copy and for skipping doomed requests (never for correctness). */
export function useOnline(): boolean {
  const { platform } = useServices();
  return useSyncExternalStore(
    (cb) => platform.onOnlineChange(cb),
    () => platform.isOnline(),
    () => true,
  );
}
