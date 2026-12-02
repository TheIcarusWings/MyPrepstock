// SPDX-License-Identifier: GPL-3.0-only
// A build-time fix for a race in @ionic/react-router 8 (StackManager), found by
// tests/e2e/tab-switch-race.spec.ts.
//
// The outlet runs its page transitions one after another (`ion-router-outlet.commit` queues), but
// StackManager decides whether a navigation needs a transition by reading the pages' classes at
// once: "the entering page is visible and the leaving page is hidden, so there is nothing to do".
// While an earlier transition is still running or queued, those classes describe the past. Example
// with Inventory (B) and Dashboard (C), during the animation that brings B in:
//   B -> C  is queued behind the animation (C still carries ion-page-hidden);
//   C -> B  sees B visible and C hidden, and is dropped;
//   the queue then runs B -> C: the URL and the tab bar say Inventory, the screen shows Dashboard.
// A person does it with Back and two quick tab taps (the animation lasts about half a second), or
// with two shortcut keys on the desktop layout.
//
// The fix: count the outlet's unfinished transitions, and while there is one, queue the navigation
// instead of dropping it (without hiding the entering page first: it is on screen). With nothing
// pending the code is the library's own.
//
// Ionic 9 rewrote this file for React Router 6; the 8 line no longer changes here. Each replacement
// must match exactly once, so a new @ionic/react-router version fails the build (and
// tests/unit/scripts/ionic-router-patch.test.ts) until this file is checked against it.
import type { Plugin } from 'vite';

/** The module the patch applies to, as a path suffix. */
export const STACK_MANAGER_FILE = '@ionic/react-router/dist/index.js';

const REPLACEMENTS: readonly { find: string; replace: string }[] = [
  {
    // The shortcut: only when no transition of this outlet is unfinished.
    find: `                    !isViewVisible(leavingViewItem.ionPageElement)) {
                    return;
                }`,
    replace: `                    !isViewVisible(leavingViewItem.ionPageElement)) {
                    if (!this.mpPendingCommits) {
                        return;
                    }
                    this.mpKeepVisible = true;
                }`,
  },
  {
    // A page queued by the branch above is on screen: do not hide it while it waits its turn.
    find: `            const skipTransition = this.skipTransition;`,
    replace: `            const skipTransition = this.skipTransition;
            const mpKeepVisible = this.mpKeepVisible;
            this.mpKeepVisible = false;`,
  },
  {
    find: `                enteringEl.classList.add('ion-page-invisible');
            }
            await routerOutlet.commit(enteringEl, leavingEl, {
                duration: skipTransition || directionToUse === undefined ? 0 : undefined,
                direction: directionToUse,
                showGoBack: !!routeInfo.pushedByRoute,
                progressAnimation,
                animationBuilder: routeInfo.routeAnimation,
            });`,
    replace: `                if (!mpKeepVisible) {
                    enteringEl.classList.add('ion-page-invisible');
                }
            }
            this.mpPendingCommits = (this.mpPendingCommits || 0) + 1;
            try {
                await routerOutlet.commit(enteringEl, leavingEl, {
                    duration: skipTransition || directionToUse === undefined ? 0 : undefined,
                    direction: directionToUse,
                    showGoBack: !!routeInfo.pushedByRoute,
                    progressAnimation,
                    animationBuilder: routeInfo.routeAnimation,
                });
            }
            finally {
                this.mpPendingCommits -= 1;
            }`,
  },
];

/** The patched source; throws when the library's code is not the code this was written for. */
export function patchStackManager(code: string): string {
  let out = code;
  for (const { find, replace } of REPLACEMENTS) {
    const count = out.split(find).length - 1;
    if (count !== 1) {
      throw new Error(
        `scripts/ionic-router-patch.ts: expected one match in ${STACK_MANAGER_FILE}, found ${count}. ` +
          'Check the patch against this @ionic/react-router version.',
      );
    }
    out = out.replace(find, () => replace);
  }
  return out;
}

/** `required`: fail a production build that did not contain the file (default true). */
export function ionicRouterPatch({ required = true }: { required?: boolean } = {}): Plugin {
  let applied = false;
  return {
    name: 'mp-ionic-router-patch',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0]!.replace(/\\/g, '/').endsWith(STACK_MANAGER_FILE)) return null;
      applied = true;
      return { code: patchStackManager(code), map: null };
    },
    buildEnd(error) {
      if (required && !error && this.environment?.mode === 'build' && !applied) {
        this.error(`scripts/ionic-router-patch.ts: ${STACK_MANAGER_FILE} was not part of the build.`);
      }
    },
  };
}
