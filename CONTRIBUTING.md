# Contributing to MyPrepstock

Thank you for helping. MyPrepstock is an offline-first app for managing
household emergency supplies. Read the README first for the project's
principles.

## Licence of your contribution

MyPrepstock is licensed under **GPL-3.0-only with an additional permission
for app store distribution** (see `LICENSE` and
`LICENSE-APPSTORE-EXCEPTION.md`).

By submitting a contribution (a pull request, patch or any other change), you
agree that:

1. your contribution is licensed under the GNU General Public License
   version 3; **and**
2. you grant the additional permission in `LICENSE-APPSTORE-EXCEPTION.md`
   for your contribution, so the project can keep publishing builds on the
   Apple App Store.

Without point 2 the project could not ship your code on iOS, so pull requests
cannot be merged unless you agree to it.

## Developer Certificate of Origin

Sign off every commit to certify that you wrote it or otherwise have the right
to submit it under these terms ([developercertificate.org](https://developercertificate.org/)):

```bash
git commit -s
```

This adds a `Signed-off-by: Your Name <you@example.com>` line to the commit.

## Ground rules

- **Offline first.** Every core feature must work with no network. Network
  features (product lookup, optional sync) must degrade gracefully.
- **No Google-only dependencies.** No Firebase, no Google Play Services, no
  Google push. The Android build must run on de-Googled phones.
- **No accounts required.** Never add a feature that forces sign-up.
- **Privacy.** Do not add analytics, tracking or third-party SDKs that send
  user data off the device.
- **Languages.** Every user-facing string goes through the translation files.
  Add both English (`en`) and Portuguese (`pt-PT`) strings in the same change.
- **Never commit secrets.** No signing keys, keystores, API tokens or Nostr
  private keys (`nsec`) in the repository, in any branch, ever.

## Reporting bugs and ideas

Open a GitHub issue. Include your platform (iOS, Android, web), app version
and the steps to reproduce.
