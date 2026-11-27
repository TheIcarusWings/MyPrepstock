<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: Russian glossary (ru)

Neutral standard Russian for Russian speakers worldwide. Register: **вы** (lower case), calm, practical, never alarmist.
Source of truth for the strings: `app/src/i18n/locales/ru/*.json` (T32). Reference translations: `en` (source), `pt-PT`, `de`, `fr`.

## Typography rules used in the files

- Quotes: `« »` (nested: `„ “`, not needed here). Dash: em dash `—` with spaces. Ellipsis: `…`. Middle dot ` · ` as in `en`.
- **No-break space (U+00A0)** between a number and a Latin unit (`1,5 L`, `20 МБ`, `100 000`) and before `ккал` when it follows a placeholder.
- Decimal comma and space as thousands separator in static texts (`1 000 L`, `1,5 L`); numbers in the app come from `Intl`.
- `ё` is written (ёмкость, ребёнок, приёма), as in careful print.
- Typographic apostrophe is never needed; a straight `'` before `{` would open ICU quoting, so none is used.
- Sentence case everywhere. Buttons use the infinitive or a short noun (`Сканировать`, `Добавить`), instructions use the polite plural imperative (`Введите`, `Проверьте`).

## Plurals

Every plural message has **`one`, `few`, `many` and `other`** (CLDR `ru`): `1 день`, `2 дня`, `5 дней`, `1,5 дня` (`other` is the genitive singular). `=0` and `=1` exact matches from `en` are kept in front of the categories. Messages that say `{n} days` where the number is only a value (not a count of things) use the abbreviation `дн.`, which needs no agreement (`цель: 7 дн.`). A script check (and the ICU parser) confirms all 123 plural blocks carry the four categories.

Patterns used:

- `Хватит на 1 день / 3 дня / 5 дней` (nominative-accusative forms after "на").
- `через 1 день / 3 дня / 5 дней`, `1 день назад / 3 дня назад / 5 дней назад`.
- `в течение 1 дня / 3 дней / 5 дней` (genitive, section "Within N days").
- `Не хватает 1 позиции / 3 позиций / 5 позиций` (genitive, so the verb never needs agreement).
- `раз в 1 месяц / 3 месяца / 6 месяцев`.
- Where `en` conjugates a verb by count ("expires" / "expire"), `ru` conjugates too: `срок годности истекает` / `сроки годности истекают`.

## Decisions

1. **Expiry: "срок годности" (noun), "годен до …" (label), "истекает" (verb), "Просрочено" (status).** The app has one date for water, food, medicine, batteries and fuel. Russian labels have "годен до" (use-by, usually on the pack) and "срок годности" (shelf life), and medicines say "годен до" too. We use the neutral pair and never decide for the user whether a product is unsafe the day after. Compact labels say "Срок" or "Без срока".
2. **Refill = "обновить" (воду), not "заменить".** "Replaced" is a stock event (item swapped for a new one) and is "Заменено", so refill needs its own word: "Обновлено", "Обновить до {date}", "Воду нужно обновить".
3. **Rotation: "ротация"; "use oldest first" = "Сначала самое старое".** "Сначала берётся самая старая партия: …" in the use helper.
4. **Days covered = "хватит на X дней".** Short form "X дн."; "Запас воды: 3 → 4 дн."; a11y "Хватит на 3 из 7 дн.".
5. **Not counted = "не учитывается"** (everywhere the app leaves an item out of a cover); "Пока не учитывается в запасе воды".
6. **Household = "семья"** (tab/section "Семья", "Ваша семья"), not the bureaucratic "домохозяйство".
7. **Tip = "чаевые"** (the iOS tip jar wording used by Russian apps).
8. **Self-filled = "налито вами"** (dates: "Налито {date}", "Дата налива"); container: "ёмкость".
9. **Latin unit symbols stay in input hints and next to code-formatted values** (`L`, `ml`, `g`, `kg`): the amount parser (`domain/units.ts`) only accepts Latin letters, and values formatted by code (`kcalText`, `volumeText`) print Latin symbols. Translated texts use `ккал` for kcal.
10. **Tab labels (max 10 characters):** Главная (7), Запасы (6), Сканер (6), Сроки (5), Настройки (9). Full names (screen titles, accessible names): Главная, Запасы, Сканер, Сроки годности, Настройки.
11. **Not translated:** MyPrepstock, Open Food Facts, ODbL, GPL-3.0, GNU General Public License, GitHub, ANEPC, App Store, iOS, Android, CC BY-SA 3.0, JSON, CSV, PDF, A4. The ANEPC leaflet title is translated as in `en`, with "на португальском языке".

## Glossary

| # | English | Russian | Notes |
|---|---|---|---|
| 1 | emergency supplies | аварийные запасы | PDF title "Опись аварийных запасов" |
| 2 | inventory (screen) | запасы | tab "Запасы"; "Назад к запасам" |
| 3 | dashboard | главная | tab "Главная" |
| 4 | scan | сканер / сканировать | tab "Сканер"; button "Сканировать" |
| 5 | expiring | сроки годности | tab "Сроки" |
| 6 | settings | настройки | |
| 7 | expiry date | срок годности | label "Годен до {date}" |
| 8 | expired | просрочено | batch line: "Срок истёк {date}" |
| 9 | no expiry | без срока | |
| 10 | days covered | хватит на X дней | short "X дн." |
| 11 | target (days) | цель | "цель: 7 дн.", "Цель в днях" |
| 12 | water per person per day | вода на человека в день | "Воды на человека в день" |
| 13 | cover (water / food) | запас воды / запас еды | |
| 14 | not counted | не учитывается | |
| 15 | short (amount) | не хватает | "не хватает {amount}" |
| 16 | gap | нехватка | `# нехватка / нехватки / нехваток` |
| 17 | batch | партия | same date and same place |
| 18 | location | место хранения | "Места хранения"; "место" in running text |
| 19 | usual place | обычное место | |
| 20 | refill (self-filled water) | обновить (воду) | not "заменить"; "Обновлено", "Пора обновить" |
| 21 | self-filled | налито вами | "Налито {date}", "Дата налива" |
| 22 | sealed bottled water | вода в закрытых бутылках | date on the label |
| 23 | rotation | ротация | "Ротация воды" |
| 24 | use oldest first | сначала самое старое | |
| 25 | used | использовано | stock event; button "Использовать {n}" |
| 26 | replaced | заменено | |
| 27 | donate | пожертвовать | "Пожертвовано" |
| 28 | remind me in 7 days | напомнить через 7 дней | |
| 29 | first-aid kit | аптечка | |
| 30 | medicine & first aid | медицина и первая помощь | category |
| 31 | usual medication | лекарства постоянного приёма | checklist item |
| 32 | essentials (checklist) | список необходимого | |
| 33 | kit review | проверка запасов | reminder and screen |
| 34 | household | семья | |
| 35 | adult / child | взрослый / ребёнок | |
| 36 | pet / dog / cat | питомец / собака / кошка | pet food: "корм для собак / кошек / питомцев" |
| 37 | go bag | тревожный чемоданчик | |
| 37a | car kit | аварийный набор для автомобиля | Bag type "in the car". Not "автоаптечка" (first aid only) |
| 37b | at home (Dashboard scope) | Дома | Segment label; as a filter it means "not in a bag" |
| 38 | torch | фонарь | headlamp: "налобный фонарь"; camera torch: "фонарик" |
| 39 | power bank | внешний аккумулятор | |
| 40 | non-perishable food | продукты длительного хранения | |
| 41 | barcode | штрихкод | |
| 42 | reminder | напоминание | |
| 43 | backup file / safety copy | файл резервной копии / страховочная копия | |
| 44 | offline | офлайн | |
| 45 | tip (support) | чаевые | |
| 46 | unit | единица / штука | unit "unit" is "штука" |
| 47 | conflict | конфликт | import preview |
| 48 | brand | бренд | |
