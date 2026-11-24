// SPDX-License-Identifier: GPL-3.0-only
// Placeholder until the onboarding task (T7) replaces it (docs/architecture.md 11.5, 19). The
// start-up gate routes here while `settings.onboardingCompletedAt` is null.
import { PlaceholderPage } from '../../components/PlaceholderPage';

export function WelcomePage() {
  return <PlaceholderPage titleKey="appName" testId="page-welcome" />;
}
