<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: Simplified Chinese glossary (zh-Hans)

Mainland-style UI Chinese. Source of truth for the strings: `app/src/i18n/locales/zh-Hans/*.json` (T32). Reference translations: `en` (source), `pt-PT`.
Address: **你** (friendly, as in common apps), often avoided altogether by impersonal phrasing ("点一下即可", "请输入…"). Tone: calm, practical, never alarmist, no political content.

## Typography rules used in the files

- **Full-width punctuation** in Chinese text: `，。：；？！（）“”`. Half-width is kept only inside Latin/number runs that are really data (`1.5 L`, `{count} × {size} L`, `{stock} / {target}`).
- **No spaces** between Chinese and numbers or ICU arguments (`目标{days}天`, `够用{days}天`). One space between a Latin word and Chinese on both sides where it helps reading (`MyPrepstock 有新版本`, `生成 PDF`, `{kcal}` unit `kcal`).
- Quotes are `“ ”` (never straight quotes: a straight `'` before `{` would start quoting in ICU).
- Ellipsis is a single `…` (loading states: `正在保存…`).
- **Plurals: only `other`.** Every English `one`/`other` pair became `{count, plural, other {#天}}`, so the ICU structure (and the argument name the parity test checks) is unchanged. `=0` and `=1` branches are kept where English has them. Where English used `count` only to pick a verb form (`expires` / `expire`, `is` / `are`), the Chinese keeps a `{count, plural, other {…}}` placeholder (a natural word such as `将`, or an empty branch) so that the argument set matches `en`.
- **Measure words** come from `units.json` and the nouns: 天 (days), 个月 (months), 个批次 (batches), 件商品 (products), 个位置 (locations), 位成人 / 个孩子 / 只狗 / 只猫 / 只宠物 (household), 瓶, 罐, 包, 袋, 盒, 箱, 片, 条, 套, 卷, 节 (batteries), 个 (containers), 件 (generic unit). The app prints a quantity as `{number} {unit}`, so a quantity reads "3 瓶".
- `kcal` and `L` / `ml` / `g` / `kg` stay Latin (as on packaging and in the number formatter); spoken forms (`升`, `千卡`) are used only in screen-reader strings.
- Tab bar: 概览 · 库存 · 扫描 · 到期 · 设置 (2 characters each). Full names: 概览, 库存, 扫描, 即将到期, 设置.

## Decision: expiry dates (保质期 vs 有效期 vs 到期)

The app has **one** date field for water, food, medicine, batteries and fuel, and cannot know what kind of date a product carries.

- **保质期** (shelf life, "best before" in practice) is the everyday word on food and drinks. On medicine and batteries it is wrong (medicine says **有效期至**, a hard limit), and for food it can read as a promise about quality only.
- **有效期** is the medicine and non-food word and sounds like a safety limit for everything.

So the UI uses the neutral **到期** ("到期日", "N天后到期", "已过期", tab "到期") which only states that the date has been reached, and **标签上的日期** ("the date on the label") where the text is about reading a label. The words 保质期 and 有效期 are **not** used in the UI, so the app never tells anyone that food is safe or unsafe, or to eat or throw something away. If a future help text explains the date, it should say: "保质期：过了之后品质可能下降；有效期（药品等）：不要超过。"

## Decision: refill = 换水, replaced = 换新

"Refill" in MyPrepstock only means replacing old self-filled water with fresh water (the usual household advice: "定期更换储备用水"). The UI says **换水** ("该换水了", "7天后换水", "已换水"), which is a form of 更换 and short enough for badges. "Replaced" (an expired item swapped for a new one) is **换新** ("已换新"), so the two actions never look alike.

## Glossary

| EN | zh-Hans | Notes |
|---|---|---|
| emergency supplies | 应急物资 | Print sheet title: 应急物资清单. |
| household | 家庭 | 家庭储备 in running text; 家庭 as the section name. |
| adult / child | 成人 / 孩子 (儿童 as a label) | `#位成人`, `#个孩子`; labels "成人" / "儿童". |
| pet (dog, cat, other) | 宠物 (狗, 猫, 其他) | `#只狗` / `#只猫` / `#只宠物`. |
| person | 人 | `#人` in the arithmetic line. |
| water per person per day | 每人每天{water}水 | "每人每天3升" style; never abbreviated. |
| drinking water (category) | 饮用水 | Category and checklist label; 水 where space is tight. |
| food | 食物 | 不易腐坏的食物 for the checklist item. |
| pet food | 宠物粮 (狗粮 / 猫粮) | |
| days covered | 够用N天 | "够用{days}天", a11y "目标X天，已够用Y天". |
| target (days) | 目标 / 储备天数 | "目标{days}天"; setting row "储备天数". |
| coverage | 储备情况 | Dashboard section heading. |
| not counted | 未计入 / 尚未计入 | Always says what to add ("请在“编辑”中填写容量"). |
| to act on | 待处理 | "{count}项待处理". |
| expiry (noun) | 到期日 | See the decision above. |
| expires | 到期 | "{days}天后到期", "今天到期". |
| expired | 已过期 | Status word, never colour alone. |
| expiring (screen) | 即将到期 (tab: 到期) | |
| use first | 先用 | "先用最旧的" for the oldest-first order. |
| rotation | 轮换 | "水的轮换" (reminders section); rule in text: "先取用最旧的批次". |
| refill | 换水 | See the decision above. |
| refilled | 已换水 | |
| replaced | 已换新 | |
| used | 已使用 | Verb on the item screen: 取用 ("取用{quantity}"). |
| donate | 捐赠 | |
| self-filled | 自行灌装 / （自装） | `（自装）` in short row labels; "自行灌装的容器" in sentences. |
| sealed (bottled water) | 密封瓶装水 | |
| fill date | 灌装日期 | |
| batch | 批次 | Same date and place. |
| product / item | 商品 / 物品 | 商品 = catalogue entry (a barcode product); 物品 = what you hold. |
| inventory | 库存 | |
| location | 位置 (settings title: 存放位置) | |
| category | 分类 / 类别 | 分类 in lists, "属于哪一类？" in the add flow. |
| essentials checklist | 必备物品清单 | |
| kit review | 储备检查 | The full periodic check; not "应急包" (that is the go bag). |
| go bag | 应急包 | Location name and illustration. |
| car kit | 车载应急包 | Bag type "in the car"; not 车载急救包 (first aid only). |
| at home (Dashboard scope) | 在家 | Segment label; as a filter it means "not in a bag". |
| first aid | 急救 | Kit: 急救包. Category: 药品与急救. |
| medication | 常用药 | Checklist item "常用药". |
| light & power | 照明与电力 | |
| fuel & cooking | 燃料与炊具 | |
| torch | 手电筒 | |
| barcode | 条码 | |
| scan | 扫描 | Verb on buttons: 扫描物品. |
| reminders | 提醒 | |
| offline | 离线 | Status chip. |
| backup / restore | 备份 / 恢复 | |
| safety copy | 安全副本 | Automatic copy made on the device. |
| export / import | 导出 / 导入 | |
| conflict | 冲突 | "保留最新" / "两者都保留". |
| Open Food Facts, ODbL, GPL-3.0, ANEPC, MyPrepstock | unchanged | Brand and licence names are never translated. The ANEPC leaflet title is translated (as English does) with "葡萄牙语" noted. |
