// SPDX-License-Identifier: GPL-3.0-only
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
// The route of the Kit review: `/kit-review` (routes.ts `kitReview`, docs/architecture.md 11.5). A lazy
// chunk: AppShell loads it with its `kitReview` namespace on first use (initial JS budget, 18.1).
//
// Entry points: the notification deep link (T17 schedules `route: ROUTES.kitReview`) and the "Next
// review" row of the Reminders screen (T12 layout, T17 logic) which must push `ROUTES.kitReview`.
// Neither screen exists yet, so nothing in the app links here until they land.
import { useIonRouter } from '@ionic/react';
import { ROUTES } from '../../../routes';
import { KitReviewScreen } from './KitReviewScreen';

export function KitReviewPage() {
  const router = useIonRouter();
  return (
    <KitReviewScreen
      onClose={() => {
        if (router.canGoBack()) router.goBack();
        else router.push(ROUTES.home, 'back', 'replace');
      }}
      onOpen={(route) => router.push(route, 'forward')}
    />
  );
}

export default KitReviewPage;
