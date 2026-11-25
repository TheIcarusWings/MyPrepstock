# App Store metadata drafts (T27)

Paste-ready text for App Store Connect. One folder per App Store localisation; each file is one
App Store Connect field, pasted as is (without the final newline). The runbook that says where each
field goes is [`../app-store.md`](../app-store.md) section C.

| File | App Store Connect field | Limit |
|---|---|---|
| `name.txt` | Name | 30 |
| `subtitle.txt` | Subtitle | 30 |
| `promotional-text.txt` | Promotional Text (can be changed later without a new build) | 170 |
| `description.txt` | Description | 4000 |
| `keywords.txt` | Keywords (comma-separated, no space after a comma) | 100 |
| `whats-new.txt` | What's New in This Version | 4000 |
| `urls.txt` | Support URL, Marketing URL; Privacy Policy URL (App Privacy page) | n/a |
| `review-notes.txt` (shared, English) | App Review Information → Notes | 4000 |

| Folder | App Store Connect language |
|---|---|
| `en/` | English (U.K.) and/or English (U.S.): the same text works for both |
| `pt-PT/` | Portuguese (Portugal) |

Check the limits after any edit, from `app/`:

```sh
npm run check:store-metadata
```

The script (`app/scripts/check-store-metadata.mjs`) counts characters as Apple does (Unicode
characters, not bytes), checks the keyword format (no space after a comma, no empty or repeated
keyword, no keyword repeating a word of the name or subtitle, which Apple already indexes) and fails
on any problem.

## Fixed answers (all languages)

- **Category:** primary **Utilities**, secondary **Lifestyle**.
- **Price:** Free. In-App Purchases: the three tips of [`../app-store.md`](../app-store.md) section F.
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
- Add a language here only when the app ships that language (see
  [`../app-store.md`](../app-store.md) section G).
