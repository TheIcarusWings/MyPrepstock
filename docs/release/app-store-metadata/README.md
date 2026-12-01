# App Store metadata drafts (T27, T34)

Paste-ready text for App Store Connect. One folder per App Store localisation; each file is one
App Store Connect field, pasted as is (without the final newline). The runbook that says where each
field goes is [`../app-store.md`](../app-store.md) section C.

| File | App Store Connect field | Limit |
|---|---|---|
| `name.txt` | Name | 30 |
| `subtitle.txt` | Subtitle | 30 |
| `promotional-text.txt` | Promotional Text (can be changed later without a new build) | 170 |
| `description.txt` | Description | 4000 |
| `keywords.txt` | Keywords (comma-separated, no space after a comma) | 100 **bytes** (UTF-8) |
| `whats-new.txt` | What's New in This Version | 4000 |
| `urls.txt` | Support URL, Marketing URL; Privacy Policy URL (App Privacy page) | n/a |
| `review-notes.txt` (shared, English) | App Review Information → Notes | 4000 |

| Folder | App Store Connect language |
|---|---|
| `en/` | English (U.K.) and/or English (U.S.): the same text works for both |
| `pt-PT/` | Portuguese (Portugal) |
| `es-ES/` | Spanish (Spain) |
| `fr-FR/` | French (France) |
| `de-DE/` | German |
| `it/` | Italian |
| `pl/` | Polish |
| `ru/` | Russian |
| `ja/` | Japanese |
| `zh-Hans/` | Chinese (Simplified) |

The folder names follow App Store Connect's own language codes (`es-ES`, `fr-FR`, `de-DE`, `it`, `pl`,
`ru`, `ja`, `zh-Hans`). Spanish, French and German each have a regional variant in App Store Connect
(for example Spanish (Latin America), French (Canada)); the Spain, France and Germany texts are
neutral enough to paste into those too if you want to cover them. The URL paths in `urls.txt` use the
website's language codes (`/es`, `/fr`, `/de`, `/it`, `/pl`, `/ru`, `/ja`, `/zh`).

## How the eight translations were made (T34)

`es-ES` to `zh-Hans` were written from the English text, following the app glossaries
(`docs/i18n/glossary-*.md`: expiry words, "covered for X days", rotation, kit review and so on), not word
for word. They say the same as the English and claim nothing more. The keywords are not translated word for word; they are what people in that market
search for. Every description says that the translations other than English and Portuguese are not
reviewed by native speakers yet and that corrections are welcome ("community review welcome"; the
same flag is `reviewed: false` in `app/src/domain/languages.ts`). Native review is still open.
Review notes stay in English (`review-notes.txt`, read by Apple reviewers only).

## Russia

Apple's In-App Purchase tip jar may not work for users in Russia, and the App Store is not fully
available there. So `ru/description.txt` says "all features are free" but **does not mention tips at
all**, and no Russian text promises that tipping works. The checker fails if the `ru` texts mention tips.
Zapstore is unaffected. Do not add a tip sentence to `ru/` later without checking that first.

Check the limits after any edit, from `app/`:

```sh
npm run check:store-metadata
```

The script (`app/scripts/check-store-metadata.mjs`) counts characters as Apple does (Unicode
characters), except keywords, which it counts in UTF-8 bytes (strictest; keeps ja, zh and ru safe),
checks that all ten localisation folders exist, checks the keyword format (no space after a comma, no empty or repeated
keyword, no keyword repeating a word of the name or subtitle, which Apple already indexes) and fails
on any problem.

## Fixed answers (all languages)

- **Category:** primary **Utilities**, secondary **Lifestyle**.
- **Price:** Free. In-App Purchases: the three tips of [`../app-store.md`](../app-store.md) section F
  (v1). The sync subscriptions of section K come with the sync release, not v1.
- **Copyright:** `2026 ` followed by your name as the App Store shows it as seller (owner's choice).
- **Age rating:** see [`../app-store.md`](../app-store.md) section C, step 6. Expected result **4+**.
- **App Privacy:** [`../app-privacy-answers.md`](../app-privacy-answers.md). Expected result
  **Data Not Collected**.
- **Export compliance and content rights:** [`../app-privacy-answers.md`](../app-privacy-answers.md)
  sections 4 and 5.

## Writing rules for later edits

- Calm and practical. No fear-mongering, no disaster imagery, no "be ready for anything" promises.
- No claims the app does not back up, and no numbers (user counts, ratings, "N% faster").
- No competitor or brand names in keywords. Open Food Facts is named in the description only
  because the app uses its data and the ODbL asks for attribution.
- Every feature named must exist in the build being submitted (guideline 2.3.1). Re-read the
  description against the release notes (`CHANGELOG.md` once T26 adds it) before each release.
- Keywords: pick words people search for in that market. Do not repeat the name or subtitle words
  (Apple indexes them already) and do not use brand names.
- **v1 texts say nothing about sync, plans or prices.** Paid sync is a later release (ADR-0011); its
  wording and the subscription terms are added then (see [`../app-store.md`](../app-store.md) section K).
  The app is still free in every v1 feature, and the tip jar stays.
- Add a language here only when the app ships that language (see
  [`../app-store.md`](../app-store.md) section G).
