// SPDX-License-Identifier: GPL-3.0-only
// useToday(): the device's local calendar date (docs/architecture.md 5.2, 11.2). It moves on at
// midnight (checked every minute) and when the app comes back from the background, so derived
// state (readiness, buckets) recomputes without a reload. Tests inject the clock via services.
import { useEffect, useState } from 'react';
import type { LocalDate } from '../../domain/types';
import { useServices } from './useServices';

const CHECK_EVERY_MS = 60_000;

export function useToday(): LocalDate {
  const { clock, platform } = useServices();
  const [today, setToday] = useState<LocalDate>(() => clock.today());
  useEffect(() => {
    const check = () => setToday(clock.today());
    const timer = setInterval(check, CHECK_EVERY_MS);
    const offResume = platform.onResume(check);
    return () => {
      clearInterval(timer);
      offResume();
    };
  }, [clock, platform]);
  return today;
}
