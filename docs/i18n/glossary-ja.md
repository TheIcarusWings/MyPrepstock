<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: Japanese glossary (ja)

Standard Japanese (Japan). Register: polite です/ます for sentences, short noun or verb-stem forms for buttons, tabs and labels. Tone: calm, practical, never alarmist (no "危険", "緊急" in running text; "防災" and "備え" are the framing).
Source of truth for the strings: `app/src/i18n/locales/ja/*.json` (T32). Reference translations: `en` (source), `pt-PT`.

## Typography rules used in the files

- Full-width punctuation: `。` `、` `：` `（）` `「」` `…` `／` between Japanese words. Half-width only inside Latin text and numbers (`1.5L`, `kcal`, `Open Food Facts`).
- **No spaces** between Japanese words, and none between a number and a Japanese counter or unit written in the string (`3日`, `1.5L`, `7日分`). Spaces stay around `×`, `=` and `→` in arithmetic.
- Separator in compound lines: the middle dot `・` (U+30FB), not `·`.
- Litres and kcal are attached to the number without a space (`{size}L`, `{kcal}kcal`). Values the app formats itself (`formatVolume`, `formatQuantity`) keep their code-defined spacing.
- Plurals: Japanese has only `other`. Every plural is written `{count, plural, other {#日}}`, with the counter inside the branch, so that the ICU structure and argument names stay identical to `en` (the parity test compares argument names). Where English only varies a verb (`runs out` / `run out`, `expires` / `expire`) the argument is kept with an empty branch (`{count, plural, other {}}`) or inside the branch text. `=0` branches are kept where `en` has them.
- Select branches (`{type, select, dog {...} other {...}}`) are translated unchanged in structure.
- Day counts use 日, "days of supply" uses 日分, months 〜か月 (hiragana か), years 〜年.
- No ruby, no katakana long-vowel inconsistency: ブラウザー, スキャナー, バッテリー (the long-vowel mark kept, as in current Apple and Google Japanese UIs); モバイルバッテリー for power bank.

## Decision: expiry dates (賞味期限 vs 消費期限)

Japanese law distinguishes, for food only:

- **賞味期限** ("best before"): a quality date. Food is usually still safe a little after it.
- **消費期限** ("use by"): a safety date for perishable food. Do not eat it after.

Medicines have **使用期限**, water bottles carry 賞味期限, batteries and gas canisters have 使用推奨期限. The app has **one** expiry concept for all of them and cannot know which applies, nor should it tell anyone to eat or throw away anything. So:

1. The UI uses the neutral **期限** everywhere ("期限：2027年3月", "期限切れ", "期限なし", "期限まであと3日"). It is correct for 賞味期限, 消費期限 and 使用期限 alike. Not 有効期限 (reads as a card or contract expiry) and not 賞味期限 (would be wrong for medicines and perishables).
2. The tab and the dashboard heading are short: tab **期限**, heading **もうすぐ期限**, screen title **期限が近いもの**.
3. Water text says **ラベルの日付 / ラベルに印字された日付**, which covers 賞味期限 without naming it.
4. **期限切れ** is the status word, never colour alone. It states a fact ("past its date") and does not say "unsafe" or "throw away".
5. The terms 賞味期限 and 消費期限 are **not** shown in the UI. If a future help text explains the date: 「消費期限：過ぎたら食べないでください。賞味期限：過ぎてもすぐに食べられなくなるわけではありませんが、品質は落ちていきます。」

## Glossary

| EN | JA | Notes |
|---|---|---|
| household | 世帯 | "あなたの世帯" (onboarding). Not "家庭" in headings (too vague for a count of people and pets); "ご家庭" only in friendly running text. |
| adult / child | 大人 / 子ども | Counter 人: "大人2人", "子ども1人". 子ども (hiragana ども), as in government material. |
| pet | ペット | Counters: 犬#匹, 猫#匹, ペット#匹. |
| emergency supplies | 防災備蓄 / 備蓄 | "防災備蓄の在庫表" (print title); 備蓄 in running text. |
| inventory (tab, screen) | 在庫 | Tab and title. 備蓄 is the concept, 在庫 the list. |
| dashboard | ホーム | Tab "ホーム". |
| scan / barcode | スキャン / バーコード | Verb: "スキャン". |
| settings | 設定 | |
| expiring (tab) | 期限 | See decision above. |
| expiry (noun) | 期限 | "期限：{date}", "期限なし". |
| expires in N days | 期限まであと#日 | Short form "あと#日". |
| expired | 期限切れ | |
| days covered | #日分 | "備蓄は5日分", "目標7日分のうち". The counter 日分 is the established way to say "days of supply". |
| target (days) | 目標 | "目標7日分". |
| water per person per day | 1人1日あたりの水（の量） | Matches the familiar 「1人1日3リットル」 guideline (the default value is set by the country preset, not by the text). |
| not counted | 未集計 / まだ集計されていません | 未集計 for short tiles, the full sentence says what to add ("「編集」で容量を追加"). 集計外 for the dashboard list of items that do not count. |
| short (amount) | 不足 | "2L不足", "不足3件". |
| gap | 不足 | "届くには" in the heading. |
| rotation | ローリングストック | The established term. Used in the water settings section title ("水のローリングストック"). |
| use oldest first | 古いものから使う | Expiring sort; helper "古いロットから使います". |
| use first | 先に使う | Batch badge. |
| refill (replace self-filled water) | 入れ替え | "入れ替え期限", "入れ替え済み", "今日入れ替えた". It means swapping old water for fresh. Not 補充 (adding more). |
| self-filled (water) | 汲み置き | "汲み置きの水", "{date}に汲み置き", "汲んだ日". 汲み置き is the standard word for tap water stored in a container. |
| sealed bottled water | 未開封のボトル入りの水 | "ラベルの日付に従います". |
| jerrican | ポリタンク | "ポリタンク20L". |
| batch | ロット | A set with the same date and place. Counter: #ロット. |
| product / item | 商品 / アイテム | 商品 = catalogue entry (counters #商品), アイテム = what you hold or an inventory line (counters #点). |
| location | 保管場所 / 場所 | 保管場所 in settings and filter titles, 場所 in short rows and counters (#か所). |
| usual place | いつもの場所 | |
| category | カテゴリ | |
| essentials (checklist) | 必須アイテム / チェックリスト | "必須アイテムのチェックリスト". |
| first-aid kit | 救急セット | Category: "常備薬・応急手当". 救急箱 is the home object; 救急セット is the neutral product word. |
| medication (usual) | 常備薬 | The checklist item and category word. |
| go bag | 非常持ち出し袋 | The established term; the location name. |
| car kit | 車載防災セット | Bag type "in the car"; not 車載救急セット (first aid only). |
| at home (Dashboard scope) | 自宅 | Segment label; as a filter it means "not in a bag". |
| kit review | 備蓄の点検 | Periodic check; "備蓄の総点検" for the full one. |
| reminder | リマインダー | "リマインダーを許可". Local notifications = "ローカル通知". |
| notification | 通知 | |
| torch / flashlight | 懐中電灯 | The phone's flash in the scanner: "ライト". |
| headlamp | ヘッドライト | |
| power bank | モバイルバッテリー | |
| battery / batteries | 電池 | Counter 本 ("単3電池4本"). |
| used / replaced / donated | 使用 / 買い替え / 寄付 | Actions. "Replaced" is 買い替え (bought a new one), to keep it apart from 入れ替え (refilled water). |
| remind me in 7 days | 7日後に通知 | |
| undo | 元に戻す | |
| remove / delete | 削除 | One word for both ("ペットを削除", "ロットを削除"). |
| offline | オフライン | |
| tip (support) | チップ | iOS tips go through In-App Purchase; "小さなチップ / 中くらいのチップ / 大きなチップ". "寄付" only for the Android donation page. |
| backup / export / import | バックアップ / 書き出し / 読み込み | |
| conflict | 競合 | "新しい方を残す / 両方残す". |
| source (ANEPC leaflet) | 出典 | Title keeps the Portuguese origin: "（ANEPCのリーフレット、ポルトガル語）". |

## Counters (units.json)

Used as `{number} {counter}` by the code (a space is inserted by `formatQuantity`, see "Known limits"). Chosen for how Japanese households count each thing:

| id | counter | Counts |
|---|---|---|
| unit | 個 | generic |
| bottle | 本 | bottles |
| can | 缶 | tins and cans |
| carton | 紙パック | milk and juice cartons |
| pack | パック | multipacks |
| jar | 瓶 | jars |
| bar | 本 | energy bars |
| bag | 袋 | bags, pouches |
| box | 箱 | boxes |
| tablet | 錠 | tablets |
| kit | セット | first-aid sets and kits |
| cartridge | 本 | gas cartridges (カセットボンベ) |
| battery | 本 | batteries |
| roll | ロール | toilet paper, tape |
| container | 個 | water containers |

## Not translated

MyPrepstock, ANEPC, Open Food Facts, ODbL, GPL-3.0, CC BY-SA 3.0, App Store, iOS, Android, JSON, CSV, A4, PDF, kcal, L, ml, g, kg.

## Known limits (for the owner)

- `formatQuantity` and `quantityText` join the number and the unit with a space (`12 本`). Japanese writes `12本`. The text of this language pack cannot fix it; it needs a locale-aware join in `i18n/format.ts` and `ui/pages/item/format.ts` (T32 may not touch app code).
- Several strings embed a value the app formats itself (`{quantity}`, `{amount}`, `{volume}`) next to Japanese particles; the order was chosen so that these read naturally with "1.5 L" and "4 本".

## Layout rewordings (T32 overflow pass)

- Pantry is **食品庫** (not パントリー: the trailing ー was stranded on its own line).
- Appearance "System" is **自動** (システム broke as システ/ム in the segmented control).
- The dashboard scan button says **スキャン** (商品をスキャン broke as ...スキャ/ン).
- The `, ` between household parts and the space between a number and its counter come from the app code, not the strings (see Known limits).
