// SPDX-License-Identifier: GPL-3.0-only
// Services are provided through React context (ADR-0005).
import { createContext, useContext, type ReactNode } from 'react';
import type { Services } from '../../services/types';

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: Services;
  children: ReactNode;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}

/** The services, or null outside a provider (shared controls also rendered in isolation). */
export function useOptionalServices(): Services | null {
  return useContext(ServicesContext);
}
