# Sync screens: design spec (task S7 of ADR-0010)

**Status:** approved by the owner on 1 Dec 2026 (canvas row "Sync between devices", artboards 91 to 128), with every recommendation in Y 12. Nothing here is built. Task S8 builds it after v1 is in the stores.

**Basis.** [`../sync/spec.md`](../sync/spec.md) (accepted 1 Dec 2026, binding; rules `SYNC-n`, states `ST-n`), [ADR-0010](../adr/0010-sync.md) sections 1 and 11.1, [ADR-0011](../adr/0011-monetization.md) (plans, section 4, D5, D12, D13, D15, task 7), [`desktop-web.md`](desktop-web.md) (dialogs) and `CLAUDE.md`. Where this document and the sync spec differ, the sync spec wins and the difference is a bug in this document.

**Design source.** Canvas row **"Sync between devices (pending approval)"**, artboards 91 to 128, on the design canvas (link in [`README.md`](README.md)). Shared stylesheet `sync.css`. Dark by default with a `theme` tweak on every artboard, except the camera (104) and the printed page (101). QR codes on the canvas are stand-in patterns. Prices are the ADR-0011 starting prices; on iOS the app shows what StoreKit returns.

Sections are cited as "Y n". Contents: Y 1 Principles and words · Y 2 Flow map · Y 3 Order of steps · Y 4 Screens, states and copy · Y 5 Status row · Y 6 i18n · Y 7 Accessibility · Y 8 Where the plan offer appears · Y 9 Platform notes · Y 10 Differences from the spec's draft texts · Y 11 Test list for S8 · Y 12 Open questions for the owner

---

## Y 1. Principles and words

1. **One home.** Everything about sync lives in Settings › Sync. The only signal outside it is a dot on the Settings tab, shown for the states marked ● in the sync spec, section 10 (SYNC-183). No banner, card, toast or notification on any other screen advertises sync or reports its state. The exceptions are the two the spec names: a toast as the direct result of something the user just did, and "Check the count" on an item (ST-15).
2. **Sync never blocks** (SYNC-180). Every screen below is reachable and usable offline unless it says "needs a connection", and the app behind any progress card is live.
3. **"Your data on this device is safe."** Every worrying state says it (SYNC-5 rule 2).
4. **Three ways in, one of which needs a plan.** Turn on sync (a plan, or your own relay for free), link this device (free), restore with the recovery code (free).
5. **Destructive steps say what happens to each device and to the recovery code before the red button.**

**Words.** The main path uses these and no others.

| Use | Never in the main path | Notes |
|---|---|---|
| sync, synced | cloud, upload, backup service | "A backup too" is said once, in 96 |
| linked device, link, unlink | pair, pairing, node | |
| recovery code | seed, mnemonic, passphrase, secret | |
| locked, "locked with a key that only your devices have" | encrypted, end-to-end, keys (plural), key rotation | "key" appears only as the lock-and-key picture, because the approved warning (SYNC-46) uses it. Rotation is "changes the lock" |
| our server, the server | relay, Nostr, mailbox, epoch | "relay" and "Nostr" appear only on Advanced (122, 123) and in the two "Advanced:" links that lead there |
| household | group, account | |
| check code (`A5BE-D706`) | fingerprint | SYNC-25 |
| plan, code | subscription tier, licence, activation key | |

## Y 2. Flow map

```
Settings (91)
  └─ Sync row ──► Sync page
        │
        ├─ sync off (ST-0)
        │    ├─ no plan:  92 iOS offer / 93 Android and web offer ──► buy, restore purchases, or 94 enter a code
        │    ├─ plan:     95 "Turn on sync"
        │    │               └─► 96 explain ─► 97 warning ─► 99 code ─► 100 two words ─► 102 setting up (ST-1) ─► 113 (ST-2)
        │    ├─ Link this device ─► 103 QR ─► [other device: 104 scan or 110 paste ─► 105 confirm]
        │    │                         └─► 107 confirm ─► (112 join, if the device has items) ─► 108 linked ─► 113
        │    │                         └─► 109 linking stopped (ST-13)
        │    ├─ Restore with recovery code ─► 126 ─► scan, or 127 type ─► (112) ─► 108 ─► 113
        │    │                                          └─► 128 nothing found (ST-11)
        │    └─ Advanced: use your own relay ─► 123 ─► 96 … (no plan asked)
        │
        └─ sync on ─► 113 status, devices, recovery code, plan, advanced
             ├─ status row: 114 (every state), 115 offline, 119 grace
             ├─ Add a device ─► 104 ─► 105 (106 on Android)
             ├─ a device ─► 117 rename ─► 118 remove ─► 97, 99, 100 (new code)
             ├─ Recovery code ─► device unlock ─► 99 (view) ─► 101 printed page
             ├─ Plan ─► 120 paused / renew ─► 121 renewed
             └─ Advanced (122) ─► 123 own relay · 124 reset ─► 97, 99, 100 · stop on this device · 125 delete synced data

Item detail ─► 116 "Check the count" (ST-15)
Web app on a computer ─► 111 (same flow in dialogs)
```

## Y 3. Order of steps when sync is switched on

1. The user taps a purchase button, "Activate" on a code, or "Turn on sync" (with a plan, or with an own relay).
2. The device makes the household secret and its device key (SYNC-21, SYNC-26). With the project relay it presents the purchase or the code at once (SYNC-143, SYNC-144), so a wrong, used or refunded code is reported on screen 94 and not after four more screens. This needs a connection. With an own relay no request is made (SYNC-151).
3. 96 explain, 97 warning, 99 code, 100 two words.
4. Only then is the first checkpoint uploaded (SYNC-45), with progress on 102.

If the user leaves between 2 and 4, sync stays off, the Sync page shows ST-12 with "Continue", and the plan is already bound to this household. If the app is deleted in that state, presenting the same purchase or code again moves the plan (SYNC-146). Nothing is uploaded before step 4.

## Y 4. Screens, states and copy

Every string is listed with its key (namespace `sync`, see Y 6). `{…}` are interpolations. Text marked **exact** is fixed by the sync spec and must not be reworded in English.

### Y 4.1 Settings row (artboard 91) · ST-0, SYNC-183

A third row in Settings › Your data, after "Print inventory sheet". On desktop it is a section in the left list under "Your data" (111).

| Key | en |
|---|---|
| `row.off.title` | Sync with another device |
| `row.off.detail` | Keep your phone and computer on the same inventory |
| `row.on.title` | Sync |
| `row.on.upToDate` | Up to date · {count, plural, one {# device} other {# devices}} |
| `row.on.waiting` | Waiting for a connection |
| `row.on.needsYou` | Needs you |
| `row.on.paused` | Paused: your plan has ended |
| `row.tabDot.a11y` | Sync needs you |

States of the row: off; on and working (detail = short status); on and needing the user (detail = the status title of Y 5, plus the "Needs you" tag and the tab dot).

### Y 4.2 Entry, sync off (92, 93, 95, 111) · ST-0, ADR-0011 4.1, 4.2, D13, SYNC-151

Common to every variant:

| Key | en |
|---|---|
| `entry.title` | Sync with another device |
| `entry.lead` | Keep the same inventory on your phone, tablet and computer. A change made on one appears on the others. |
| `entry.fact.private.title` | Only your devices can read it |
| `entry.fact.private.body` | Your inventory is locked on this device before it is sent. We cannot open it. |
| `entry.fact.noAccount.title` | No account |
| `entry.fact.noAccount.body` | No email and no password. You link devices by scanning a code. |
| `entry.fact.offline.title` | Still works offline |
| `entry.fact.offline.body` | Changes wait on the device and sync when you are back online. |
| `entry.already.section` | Already syncing? |
| `entry.link.title` | Link this device |
| `entry.link.detail` | Join the devices you already sync. Needs no second plan |
| `entry.link.detailCode` | Join the devices you already sync. Needs no second code |
| `entry.link.titleWeb` | Link this browser |
| `entry.restore.title` | Restore with recovery code |
| `entry.restore.detail` | For a new phone, or when no other device is at hand |
| `entry.advanced.section` | Advanced |
| `entry.ownRelay.title` | Use your own relay |
| `entry.ownRelay.value` | Free |
| `plan.section` | Plan |
| `plan.why` | Sync runs on a server that costs money to keep, so it needs a plan. Everything else in MyPrepstock stays free. |
| `plan.personal.who` | One person, all their devices |

**iOS, no plan (92).** In-App Purchase only.

| Key | en |
|---|---|
| `plan.ios.yearly.title` | Personal, yearly |
| `plan.ios.yearly.detailTrial` | One person, all their devices · 14 days free first |
| `plan.ios.yearly.price` | {price} a year |
| `plan.ios.monthly.title` | Personal, monthly |
| `plan.ios.monthly.price` | {price} a month |
| `plan.ios.cta.trial` | Start 14 days free |
| `plan.ios.cta.yearly` | Subscribe for {price} a year |
| `plan.ios.cta.monthly` | Subscribe for {price} a month |
| `plan.ios.terms.trial` | Then {price} a year, charged to your Apple Account. The plan renews until you cancel in your App Store settings, at least a day before the period ends. |
| `plan.ios.terms` | Charged to your Apple Account. The plan renews until you cancel in your App Store settings, at least a day before the period ends. |
| `plan.ios.restore` | Restore purchases |
| `plan.ios.haveCode` | I have a code |
| `plan.termsOfUse` | Terms of Use |
| `plan.privacyPolicy` | Privacy Policy |
| `plan.ios.website.title` | Buy on the website instead |
| `plan.ios.website.detail` | Opens myprepstock.com in your browser |
| `plan.ios.restore.none` | No purchase was found for this Apple Account. |
| `plan.ios.restore.done` | Your plan was restored. |
| `plan.ios.failed` | The purchase did not go through. You were not charged. |

Rules for 92:

1. Price, period and what the plan contains are on screen before any purchase (guideline 3.1.2). Prices come from StoreKit, formatted by it. If the products cannot be loaded, the two options are replaced by "Plans could not be loaded. Check your connection and try again." (`plan.ios.loadFailed`) with "Try again"; Restore purchases and I have a code stay.
2. The trial line and `plan.ios.cta.trial` show only when StoreKit reports the introductory offer as available for this user.
3. **No website price, no Bitcoin, no discount, no checkout link**, except rule 4.
4. `plan.ios.website.*` exists only when the storefront check says US or an EU storefront (D13). It is one row under the legal links. What it may say beyond these two strings is checked against Apple's wording at build time. Canvas: tweak `storefront` on artboard 92.
5. Only **Personal** is offered in phase 1 (Y 12 question 1).
6. "I have a code" opens 94 and never says where codes are sold (3.1.3(b)).

**Android and web, no plan (93).** No store payment.

| Key | en |
|---|---|
| `plan.code.why` | A plan is a code that you buy once a year on our website. |
| `plan.code.enter` | Enter a code |
| `plan.code.buy` | Buy a code on myprepstock.com |
| `plan.code.price` | Personal: {card} a year by card, or {btc} with Bitcoin. One code covers all your devices for a year. It does not renew by itself. |
| `entry.ownRelay.detail` | Free. For people who run their own Nostr relay |

"Buy a code" opens the website checkout in the system browser (external-link icon, and "opens in your browser" in the accessible name). The free web app that is not linked never contacts the server (SYNC-59 rule 1).

**With a plan, sync off (95).**

| Key | en |
|---|---|
| `entry.planActive` | Personal plan · active until {date} |
| `entry.turnOn` | Turn on sync |
| `entry.planAndAdvanced.section` | Plan and advanced |

### Y 4.3 Enter a code (94) · SYNC-144, SYNC-153

Sheet on phones, 480 px dialog on desktop. The field accepts paste, ignores case, spaces and hyphens, shows the text in groups of five after `MPS-`, and has `autocapitalize="characters"`, `autocomplete="off"`, `spellcheck="false"`.

| Key | en |
|---|---|
| `code.title` | Enter your code |
| `code.lead` | It starts with MPS and is on the page you saw after paying. One code covers all your devices for a year. |
| `code.label` | Code |
| `code.hint` | Capitals, spaces and hyphens do not matter. |
| `code.paste` | Paste |
| `code.activate` | Activate |
| `code.checking` | Checking the code |
| `code.error.invalid` | That is not a MyPrepstock code. Check it and try again. |
| `code.error.used` | This code is already in use by another household. |
| `code.error.revoked` | This code was refunded and no longer works. |
| `code.error.expired` | This code has run out. Enter a new one. |
| `code.error.limit` | This code was moved too many times this month. Try again in a few days. |
| `code.error.unavailable` | The code could not be checked just now. Try again in a moment. |
| `code.error.offline` | Connect to the internet to check the code. |
| `code.renewed` | Your plan now runs until {date}. |

Errors map to the `error` words of SYNC-141. An error is one line under the field, announced, and the field keeps its text.

### Y 4.4 Turn on sync, step 1: what is sent and who can read it (96) · SYNC-5, SYNC-65, spec 9.3, SYNC-87, SYNC-96

| Key | en |
|---|---|
| `flow.step` | Step {n} of {total} |
| `flow.close` | Close |
| `flow.back` | Back |
| `flow.continue` | Continue |
| `explain.title` | What sync sends, and who can read it |
| `explain.here.title` | On this phone |
| `explain.here.body` | Your inventory is locked with a key that only your devices have, before anything is sent. |
| `explain.server.title` | On our server |
| `explain.server.body` | Only the locked copy. We can see that it exists, how big it is and when it changes. We cannot see a single item. |
| `explain.server.bodyOwn` | Only the locked copy. Whoever runs the relay can see that it exists, how big it is and when it changes, not what is in it. |
| `explain.others.title` | On your other devices |
| `explain.others.body` | They get the key when you link them by scanning a code. Nothing else can open the copy. |
| `explain.know.section` | Good to know |
| `explain.synced.title` | What syncs |
| `explain.synced.body` | Items, quantities, dates, places, your household and targets, kit reviews |
| `explain.local.title` | What stays on each device |
| `explain.local.body` | Language, appearance, reminder times |
| `explain.reminders.title` | Reminders |
| `explain.reminders.body` | Each device updates its reminders when you open the app on it |
| `explain.backup.title` | A backup too |
| `explain.backup.body` | If this phone is lost, the synced copy brings everything back |
| `explain.privacy` | Read the privacy policy |

"On this phone" becomes "On this tablet" or "In this browser" by platform (`explain.here.title_tablet`, `_web`); the same three variants exist wherever a string says "this phone".

### Y 4.5 Step 2: the warning (97; pt-PT proposal 98) · SYNC-43, SYNC-46

All **exact**:

| Key | en |
|---|---|
| `warning.title` | Keep your recovery code safe |
| `warning.p1` | Your synced data is locked with a key that only your devices have. We do not have it and we cannot reset it. |
| `warning.p2` | If you lose every linked device and this code, your synced data cannot be recovered by anyone, including us. |
| `warning.p3` | Anyone who has this code can read and change your inventory. Keep it private. |
| `warning.checkbox` | I understand that MyPrepstock cannot recover my data without this code. |
| `warning.short` | Without this code or a linked device, your synced data cannot be recovered by anyone. |

Not exact: `warning.show` = "Show my recovery code". The button is disabled until the box is ticked. Nothing on this screen is behind a link or a disclosure. The same screen opens after Reset sync and after removing a device.

pt-PT text proposed on artboard 98 (Y 12 question 6):

> **Guarde o seu código de recuperação em segurança**
> Os seus dados sincronizados estão protegidos com uma chave que só os seus dispositivos têm. Nós não a temos e não a podemos repor.
> Se perder todos os dispositivos ligados e este código, os seus dados sincronizados não podem ser recuperados por ninguém, nem por nós.
> Quem tiver este código pode ler e alterar o seu inventário. Mantenha-o privado.
> Caixa: "Compreendo que o MyPrepstock não consegue recuperar os meus dados sem este código." Botão: "Mostrar o meu código de recuperação".

### Y 4.6 Step 3: the recovery code (99) and the printed page (101) · SYNC-40, 41, 43, 44, 47, 49

Layout: the 24 words in a numbered grid read across (3 columns on a phone, 4 from 600 px), then the QR beside one sentence, then the three offers, then the short warning and the button. The words are English in every language and are never translated, hyphenated or auto-corrected (`lang="en"`, `translate="no"` on the list).

| Key | en |
|---|---|
| `code24.title` | Your recovery code |
| `code24.meta` | Check code {fingerprint} · made {date} |
| `code24.qrCaption` | The same code as a QR. On a printed sheet, one scan restores a new phone. |
| `code24.save.section` | Save it now |
| `code24.pm.title` | Save to password manager |
| `code24.pm.detail` | Where you keep your other important passwords |
| `code24.pm.account` | MyPrepstock recovery code {fingerprint} |
| `code24.print.title` | Add to printed checklist |
| `code24.print.detail` | A last page with this code, for your documents folder |
| `code24.copy.title` | Copy |
| `code24.copy.detail` | Paste it into your password manager now. |
| `code24.copied` | Copied. Paste it into your password manager now. |
| `code24.screenshot` | Avoid a screenshot: it ends up in your photo library and its backups. |
| `code24.saved` | I have saved it |
| `code24.done` | Done |
| `code24.unlock` | Unlock to show your recovery code |
| `code24.show` | Show |
| `code24.seen.title` | Has someone else seen this code? |
| `code24.seen.body` | Reset sync to replace it. Whoever has the old code is then locked out. |
| `code24.relay` | Relay: {url} |

Rules:

1. "Save to password manager" uses the platform route of SYNC-44 (native call on iOS, Credential Manager on Android 14 and later, a script-handled form on the web and on older Android). No offer counts as proof; the button below is always "I have saved it" and step 4 always follows.
2. "Add to printed checklist" opens the Print page with "Include the sync recovery code" switched on. It does not print by itself.
3. Viewing later (Settings › Sync › Recovery code): behind the device unlock on native, behind a "Show" tap on the web, words hidden until then. The step bar is gone, the button reads "Done", and the `code24.seen.*` block with a "Reset sync" row is shown above it (SYNC-49). ST-12 opens this screen with the step bar.
4. `code24.relay` shows only for a household on its own relay.

**Print dialog and printed page (101).**

| Key | en |
|---|---|
| `print.include` | Include the sync recovery code |
| `print.include.detail` | Adds a last page with the code. Keep the printout private |
| `print.shareWarning` | This file contains your recovery code. |
| `print.page.title` | MyPrepstock sync recovery code |
| `print.page.kicker` | Page {n} of {total} · keep private |
| `print.page.howTitle` | To get your inventory back |
| `print.page.how` | Install MyPrepstock, open Settings, then Sync, then “Restore with recovery code”, and scan this square. |
| `print.page.noCamera` | No camera? Type the 24 words below instead, in order. |
| `print.page.keep` | Keep this page with your important documents. Do not photograph or share it. (**exact**) |
| `print.page.foot` | Anyone who has this code can read and change your inventory. |

The switch is off by default and visible only while sync is on. The page has its own sheet, light only: title, check code and date, QR (with `code24.relay` under it when it applies), the words numbered down four columns of six, `warning.short` and `print.page.keep` in a ruled box. The HTML print path gets the same page.

**Kit review (no artboard; one row in the existing list)** · SYNC-48

| Key | en |
|---|---|
| `kitReview.recoveryCode` | You still know where your recovery code is |
| `kitReview.recoveryCode.action` | Show code |

### Y 4.7 Step 4: check two words (100) · SYNC-45

| Key | en |
|---|---|
| `check.title` | Check your code |
| `check.lead` | Look at the code where you saved it, and type two of its words. Then sync starts. |
| `check.word` | Word {n} |
| `check.correct` | Correct |
| `check.wrong` | That is not word {n}. Look at your saved code and try again. |
| `check.start` | Start syncing |
| `check.scan` | Scan the printed QR instead |

Two positions chosen at random each time the screen opens. The field offers matching code words once two letters are typed; a tap or Enter accepts. No limit on attempts and no delay: the secret is already on this device. "Start syncing" enables when both are right.

### Y 4.8 Setting up, joining, restoring (102, 108) · ST-1, SYNC-58, SYNC-180

| Key | en |
|---|---|
| `setup.title` | Setting up sync |
| `setup.sent` | {done} of {total} items sent. You can keep using the app. |
| `setup.getting.title` | Getting your inventory |
| `setup.received` | {done} of {total} items. You can start using the app now. |
| `linked.title` | This device is linked |
| `linked.devices.section` | Your devices |
| `linked.done` | Done |
| `linked.toastOther` | {name} was added |

### Y 4.9 Link this device: the new device (103, 107, 109, 111) · SYNC-50, 51, 54, 55, 57, 59

| Key | en |
|---|---|
| `link.new.title` | Link this device |
| `link.new.titleWeb` | Link this browser |
| `link.new.lead` | On a device that already syncs, open Settings, then Sync, then “Add a device”, and scan this code. |
| `link.new.leadPhone` | On your phone, open Settings, then Sync, then “Add a device”, and scan this code. |
| `link.new.valid` | Valid for {time} |
| `link.new.expired` | This code has run out. |
| `link.new.again` | Show a new code |
| `link.new.name` | Name of this device |
| `link.new.noCamera.section` | No camera on the other device? |
| `link.new.copy.title` | Copy the code as text |
| `link.new.copy.detail` | Paste it on the other device under “Enter the code as text” |
| `link.new.copied` | Copied. Paste it on your other device. |
| `link.new.recovery` | Use my recovery code instead |
| `link.new.ownRelay` | Advanced: my household uses its own relay |
| `link.new.noData` | This code holds none of your data. It only lets your other device hand this one the key. |
| `link.new.waiting` | Waiting for your other device |
| `link.new.webStorage` | A browser can clear a website’s data. If that happens, link this browser again and everything comes back. |
| `link.confirmNew.title` | Does your other device show this number? |
| `link.confirmNew.body` | Look at the device you scanned with. Link only if both numbers are the same. |
| `link.confirmNew.yes` | Yes, link this device |
| `link.confirmNew.no` | No |
| `link.failed.title` | Linking was stopped. Start again. (**exact**) |
| `link.failed.timeout` | The code ran out of time. |
| `link.failed.no` | The numbers did not match. |
| `link.failed.twoAnswers` | Two answers arrived for the same code, so neither was used. |
| `link.failed.old` | That code was made more than 10 minutes ago. |
| `link.failed.noAnswer` | The other device did not answer. |
| `link.failed.clock` | The date or time on one of the devices looks wrong. |
| `link.failed.safe` | Nothing was shared, and nothing on this device has changed. |
| `link.failed.close` | Close |

States of 103: QR with countdown (5 minutes, SYNC-55); the last 30 seconds are announced once; expired (QR replaced by `link.new.expired` and `link.new.again`); waiting (after the code was copied, same screen); answer received (replaced by 107). The question of 107 is the spec's "Does your other device show 758 655?" split into a heading and the digits, so the digits can be large and read out one by one.

### Y 4.10 Add a device: the linked device (104, 105, 106, 110) · SYNC-52, 53, 57

| Key | en |
|---|---|
| `add.title` | Add a device |
| `add.point` | Point at the code on the new device |
| `add.where` | On the new device: Settings, Sync, “Link this device”. |
| `add.asText` | Enter the code as text |
| `add.paste.title` | Enter the code from the new device |
| `add.paste.lead` | On the new device, tap “Copy the code as text”, send it to this phone, and paste it here. |
| `add.paste.label` | Linking code |
| `add.paste.warn` | Use only a code you copied from your own device. You will check a six-digit number on both devices next. |
| `add.paste.invalid` | That is not a linking code from MyPrepstock. |
| `add.confirm.title` | Add “{name}” to your household? (**exact**) |
| `add.confirm.check` | Check that the other device shows the same number. (**exact**) |
| `add.confirm.differ` | If the numbers differ, tap Cancel: someone else may have seen the code. |
| `add.confirm.add` | Add device |
| `add.cancel` | Cancel |
| `add.offline` | Connect to the internet to add a device. |
| `add.notLinking` | This is a recovery code, not a linking code. Use it under “Restore with recovery code” on the new device. |

104 is the existing scanner in QR mode: same screen, torch and camera-denied state as Scan, a square frame. It reads both QR formats (`MPSP1:` here; `MPSR1:` gives `add.notLinking`). Nothing is sent before "Add device" (SYNC-53).

### Y 4.11 Joining with existing data (112) · SYNC-114

Shown only when the device is not empty and has never belonged to this household. Not shown on a re-link after a reset.

| Key | en |
|---|---|
| `join.title` | This phone already has items |
| `join.counts` | This phone holds {here} items. The household you are joining holds {there}. |
| `join.countsUnknown` | This phone holds {here} items. |
| `join.safety` | A safety copy of this phone’s data was saved first. |
| `join.safetyWeb` | Download a safety copy of this browser’s data first. |
| `join.safetyWeb.action` | Download a safety copy |
| `join.use.title` | Use the household’s data (**exact**) |
| `join.use.body` | This phone’s {here} items are replaced by the household’s {there}. Its own language, appearance and reminder times stay. |
| `join.add.title` | Add this device’s items to the household (**exact**) |
| `join.add.body` | Choose this only if this device holds items that are not in the household yet. Items both have will be counted twice. (**exact**) |
| `join.continue` | Continue |
| `join.stop` | Stop, and do not link this phone |

"Use the household's data" is preselected. The safety copy is written before this screen appears; if writing it fails, the screen does not appear and the link is abandoned with "A safety copy could not be saved, so nothing was changed." (`join.safetyFailed`). "Stop" performs SYNC-164 on this device and leaves its data as it was.

### Y 4.12 Sync page, sync on (113, 115) · ST-2 to ST-4, SYNC-161, SYNC-119

Order: status row (Y 5), Devices, Recovery code, Plan, Advanced.

| Key | en |
|---|---|
| `page.title` | Sync |
| `devices.section` | Devices |
| `devices.this` | This device |
| `devices.added` | Added {date} |
| `devices.addedSeen` | Added {date} · last seen {date2} |
| `devices.add` | Add a device |
| `recovery.section` | Recovery code |
| `recovery.row` | Recovery code |
| `plan.row.renews` | Renews {date} |
| `plan.row.until` | Until {date} |
| `plan.row.ended` | Ended {date} |
| `plan.row.ownRelay` | Not needed: your own relay |
| `advanced.row` | Advanced |

Under the Recovery code row: `warning.short`.

### Y 4.13 A device: rename and remove (117, 118) · SYNC-160 to 164, SYNC-168

| Key | en |
|---|---|
| `device.name` | Name |
| `device.kind` | Kind |
| `device.kind.ios` / `.android` / `.web` | iPhone or iPad / Android / Web browser |
| `device.added` | Added |
| `device.lastSeen` | Last seen |
| `device.saveName` | Save name |
| `device.remove` | Remove this device |
| `device.stopHere` | Stop syncing on this device |
| `device.name.default.ios` / `.android` / `.web` | iPhone / Android phone / {os}, {browser} |
| `remove.title` | Remove {name}? |
| `remove.stillHave` | **Still have it?** Open MyPrepstock on it and choose “Stop syncing on this device”. Nothing else changes. |
| `remove.lost` | **Lost, sold or stolen?** Remove it here. To lock it out, MyPrepstock changes the lock on your synced data: |
| `remove.step1` | You get a new recovery code. The old one stops working. |
| `remove.step2` | Your other devices are unlinked and must be linked again with a scan: {names}. |
| `remove.step2.none` | No other device needs linking again. |
| `remove.step3` | {name} keeps what it has today and receives nothing new. |
| `remove.foot` | Your inventory is not changed. This needs a connection. |
| `remove.confirm` | Remove and reset sync |

Name: 1 to 40 characters, trimmed; saving an empty name is not possible. "Remove and reset sync" is SYNC-163 and continues with 97, 99, 100 for the new code. The sheet for "This device" shows `device.stopHere` instead of `device.remove`.

### Y 4.14 Plan (119, 120, 121) · ST-6a, ST-6b, SYNC-125, 147, 148, 153

| Key | en |
|---|---|
| `planPage.title` | Plan |
| `planPage.active.title` | Personal plan |
| `planPage.active.renews` | Renews on {date}. |
| `planPage.active.until` | Runs until {date}. It does not renew by itself. |
| `planPage.manage` | Manage in App Store settings |
| `planPage.code.row` | Code |
| `planPage.code.new` | Enter a new code |
| `planPage.what.section` | What this means |
| `planPage.paused.reason` | Your Personal plan ended on {date}. |
| `planPage.stays.title` | Your data stays on this device |
| `planPage.stays.body` | Everything in MyPrepstock still works |
| `planPage.waiting.title` | {count, plural, one {# change is waiting} other {# changes are waiting}} |
| `planPage.waiting.body` | They are sent when sync is on again |
| `planPage.kept.title` | The synced copy is kept until {date} |
| `planPage.kept.body` | After that it is deleted from the server. Your devices keep everything and send it again if you renew later |
| `planPage.renew.section` | Renew |
| `planPage.renewed.status` | Sync is on again. {count, plural, one {# waiting change was sent} other {# waiting changes were sent}}. |
| `planPage.renewed.toast` | Plan renewed. Thank you. |

States: active (status and manage row); grace (119: status row ST-6a on the Sync page, the Plan page as paused but titled with the grace text); paused (120); renewed (121). The renew block is the offer of Y 4.2 for the platform: In-App Purchase with Restore purchases, I have a code and the legal links on iOS; "Enter a new code" and "Buy a code on myprepstock.com" on Android and the web. A household on its own relay has no Plan page; the row reads `plan.row.ownRelay`.

### Y 4.15 Advanced (122), own relay (123) · SYNC-151, SYNC-85, SYNC-42, D15

| Key | en |
|---|---|
| `advanced.title` | Advanced |
| `advanced.relay.section` | Relay |
| `advanced.ownRelay.detail` | Free, and needs no plan |
| `advanced.ownRelay.off` / `.on` | Off / On |
| `advanced.relay.foot` | A relay is the server that carries your locked data between devices. MyPrepstock uses its own in the EU unless you name another. |
| `advanced.reset.section` | If someone may have seen your recovery code |
| `advanced.reset.title` | Reset sync |
| `advanced.reset.detail` | New recovery code. Other devices must be linked again |
| `advanced.stop.section` | Stop |
| `advanced.stopHere.title` | Stop syncing on this device |
| `advanced.stopHere.detail` | Keeps your data here. Your other devices carry on |
| `advanced.delete.title` | Stop syncing and delete synced data |
| `advanced.delete.detail` | Deletes the copy on the server. Devices keep their data |
| `advanced.giveAway` | If you are giving this device away, also use Reset sync on another device. (**exact**) |
| `relay.title` | Your own relay |
| `relay.lead` | MyPrepstock can sync through a Nostr relay that you run or trust, instead of ours. It is free and needs no plan. Your data is locked in the same way. |
| `relay.label` | Relay address |
| `relay.checking` | Checking the connection |
| `relay.connected` | Connected. |
| `relay.failed` | No answer from this address. Check it and try again. |
| `relay.notWss` | The address must start with wss:// |
| `relay.open` | This relay lets anyone download your encrypted data. It cannot be read without your key, but its size and timing are visible. (**exact**) |
| `relay.before.section` | Before you switch |
| `relay.same.title` | Every device uses the same relay |
| `relay.same.body` | On a new device, choose “My household uses its own relay” when you link or restore |
| `relay.sees.title` | The relay’s owner can see |
| `relay.sees.body` | Your network address, when you sync, and how much. Not what you store |
| `relay.moves.title` | Your synced copy moves |
| `relay.moves.body` | It is sent to the new relay and removed from the old one |
| `relay.use` | Use this relay |
| `relay.back` | Go back to the MyPrepstock relay |
| `relay.back.needsPlan` | The MyPrepstock relay needs a plan. |

Rules: with an own relay the app makes no entitlement request and shows no purchase screen on the sync path (SYNC-151). `relay.open` is shown once, when the relay accepts an unauthenticated read. "Go back to the MyPrepstock relay" leads to the Plan offer only if the household has no plan.

### Y 4.16 Reset sync (124), stop here, stop and delete (125) · SYNC-163, 164, 165, 146

| Key | en |
|---|---|
| `reset.title` | Reset sync? |
| `reset.lead` | Use this if someone else may have seen your recovery code, or a linked device is lost or stolen. |
| `reset.step1` | You get a new recovery code. The old one stops working. |
| `reset.step2` | {names} {count, plural, one {is} other {are}} unlinked. Link each one again with a scan. |
| `reset.step3` | Until then they keep their data and receive nothing new. |
| `reset.unchanged` | Your inventory and your plan are not changed. |
| `reset.confirm` | Reset sync |
| `reset.offline` | Connect to the internet to reset sync. |
| `reset.resume` | Reset sync was interrupted. It continues now. |
| `stopHere.title` | Stop syncing on this device? |
| `stopHere.body` | This phone keeps everything and stops syncing. Your other devices carry on. |
| `stopHere.confirm` | Stop syncing |
| `stopHere.done` | Sync is off on this device. |
| `delete.title` | Stop syncing and delete synced data? |
| `delete.copy.title` | The synced copy is deleted |
| `delete.copy.body` | Copies in the server’s backups disappear within 30 days |
| `delete.devices.title` | Every device keeps its data |
| `delete.devices.body` | This phone stops syncing now. Your other devices stop the next time they are opened |
| `delete.code.title` | Your recovery code stops working |
| `delete.code.body` | There is nothing left for it to restore |
| `delete.plan.title` | Your plan is not cancelled |
| `delete.plan.body.ios` | You can use it to start syncing again. To stop paying, cancel in your App Store settings |
| `delete.plan.body.code` | You can use it to start syncing again until {date} |
| `delete.checkbox` | I understand that the synced copy will be deleted. |
| `delete.confirm` | Delete synced data |
| `delete.done` | Synced data deleted. Your data on this device is unchanged. |

"Stop syncing on this device" is a sheet with `stopHere.*` and `advanced.giveAway`. "Delete all data" in Settings (v1) on a synced device adds one sentence to its existing confirmation: "This device also stops syncing. Your other devices keep their data." (`deleteAll.syncNote`, SYNC-166).

### Y 4.17 Restore (126, 127, 128) · SYNC-42, SYNC-57 rule 2, ST-11

| Key | en |
|---|---|
| `restore.title` | Restore with your recovery code |
| `restore.lead` | Get your inventory back on this phone. You need the code you saved when you turned sync on. No other device is needed. |
| `restore.scan.title` | Scan the QR code |
| `restore.scan.detail` | On your printed sheet |
| `restore.type.title` | Type the 24 words |
| `restore.type.detail` | From your password manager or a handwritten copy |
| `restore.ownRelay` | Advanced: I use my own relay |
| `restore.lostCode` | Lost your code but still have a linked device? Open Sync on it and choose Recovery code. |
| `restore.words.title` | Type your recovery code |
| `restore.words.progress` | Word {n} of 24. The words are always English. |
| `restore.words.matches` | Words that match |
| `restore.words.pasteAll` | Paste all |
| `restore.words.unknown` | “{word}” is not one of the code words. |
| `restore.words.checksum` | These 24 words do not make a valid code. Check each one against your copy. |
| `restore.words.restore` | Restore |
| `restore.notLinkingCode` | This is a linking code, not a recovery code. |
| `restore.none.title` | No synced data was found for this code. (**exact**) |
| `restore.none.replaced` | It was replaced on {date} by a newer code. (**exact**) |
| `restore.none.deleted` | The synced data for this code was deleted on {date}. |
| `restore.none.newer.title` | Look for a newer code |
| `restore.none.newer.body` | A later printed sheet, or a later entry in your password manager |
| `restore.none.relay.title` | Do you use your own relay? |
| `restore.none.relay.body` | Enter its address under Advanced and try again |
| `restore.none.checkCode` | This code’s check code |
| `restore.none.unchanged` | Nothing on this phone was changed. |
| `restore.none.again` | Try another code |
| `restore.lostPhone` | If the old phone was lost or stolen, reset sync now so it is locked out. |

127: 24 numbered slots filled in order; the current slot is outlined; matching words appear after two letters; space or Enter accepts the single match; Backspace in an empty slot goes back one. A paste of 24 words (any separators, any case) fills everything. `restore.lostPhone` is a one-time line on the Sync page after a restore, with a "Reset sync" button.

### Y 4.18 Check the count (116) · ST-15, SYNC-99

| Key | en |
|---|---|
| `count.tag` | Check the count |
| `count.body` | Two devices used the last {unit} at about the same time. Count what is on the shelf and enter it here. |
| `count.label` | {unit} on the shelf |
| `count.save` | Save count |

On the item only: a card on Item detail and the tag on its Inventory row. Never a dialog, a notification or a Settings state.

## Y 5. The status row (113, 114, 115, 119)

One row at the top of the Sync page, always present (SYNC-183). Three looks: **working** (pine), **nothing to do** (neutral grey), **needs you** (amber with a warning shape; these are the ● states and they alone put the dot on the Settings tab). At most one button.

| State | Look | `status.*.title` | `status.*.body` | Button |
|---|---|---|---|---|
| ST-1 | working, spinner | Setting up sync | {done} of {total} items sent. You can keep using the app. | none |
| ST-2 | working | Up to date | Synced {when}. The last change came from {device}. | none |
| ST-3 | working, spinner | Syncing | Synced {when}. | none |
| ST-4 | nothing to do | Waiting for a connection | Last synced {when}. Changes are kept on this device and sent later. | none |
| ST-5 ● | needs you | Sync has not worked since {when} | Your data on this device is safe. | Try again |
| ST-6a ● | needs you | Your plan ended on {date} | Sync stops on {date2}. Nothing on this device is deleted. | Renew |
| ST-6b ● | needs you | Sync is paused | Everything on this device still works. Renew to sync again. | Renew |
| ST-7 ● | needs you | Update needed | Update MyPrepstock on this device to keep syncing. | Update |
| ST-8 ● | needs you | Check the date and time | The date or time on this device looks wrong. Sync continues when it is corrected. | none |
| ST-9 ● | needs you | This device is no longer linked | Your data on it is safe. Link it again to sync. | Link again |
| ST-10 ● | needs you | Your synced data is full | It has reached the {limit} limit, so new changes stay on this device. Deleting items you no longer keep makes room. | Try again |
| ST-12 ● | needs you | Finish saving your recovery code | Sync starts once you have checked two words of the code. | Continue |
| ST-14 | nothing to do | Sync is not available on this device | This device cannot lock data safely, so sync stays off. Everything else works. | none |

Other keys: `status.when.now` "just now", `status.when.minutes` "{n} minutes ago" (and hours, "yesterday", a date), `status.ownRelay` "Relay: {url}" (a second line on ST-5 for an own relay), `status.tryAgain`, `status.renew`, `status.update`, `status.linkAgain`, `status.continue`.

ST-0 is Y 4.2. ST-11 and ST-13 are flow screens (Y 4.17, Y 4.9). ST-15 is Y 4.18. In ST-14 the entry page shows this row in place of the plan offer and the three ways in. In ST-9 "Link again" opens 103 and the join question is skipped when the household is the one the device belonged to.

## Y 6. i18n

1. One lazy namespace, **`sync`**, loaded with the sync chunk; `en` and `pt-PT` are added together, then the other eight languages through the placeholder process of architecture §14.5. The two Settings-row strings needed before the chunk loads (`row.off.title`, `row.off.detail`) and the status titles the row can show live in `settings` under `settings:sync.*`. The kit-review and print strings go into `kitReview` and `pdf`.
2. Interpolation, plurals and date formats follow the existing files (`{name}`; ICU plurals as in `exportImport`). Dates use the app's formatter, never a hand-built string.
3. **Never translated:** the 24 code words, the check code, linking and recovery QR text, activation codes, relay addresses. They are marked `translate="no"` and `dir="ltr"`.
4. **Exact strings.** The English of every key marked **exact** is copied from the sync spec. A unit test compares `warning.*` with the text in `docs/sync/spec.md` SYNC-46.
5. "this phone" has three variants chosen by platform and form factor: phone, tablet, browser.
6. Length: the artboards were checked against pt-PT for the longest strings (98). Buttons wrap to two lines instead of shrinking; the six digits and the word grid never wrap.
7. Legal links and prices are not in the translation files: prices come from StoreKit or from one bundled constant (Y 12 question 3).

## Y 7. Accessibility

1. **QR alternatives.** No step depends on a camera or on seeing a QR. Linking: "Copy the code as text" on the new device and "Enter the code as text" on the linked one (SYNC-57). Recovery: the 24 words, always on the same screen as the QR. Each QR is an image with a name ("Linking code as a QR code", "Recovery code as a QR code") and is followed in reading order by its text alternative.
2. **The six-digit code** is one text element whose accessible name is the digits separated by spaces in two groups ("7 5 8, 6 5 5"), so a screen reader says digits and not a number. It is 46 px, tabular, at least 7:1 contrast, and never truncated. When the second screen's code arrives it is announced once (`aria-live="polite"`).
3. **The 24 words** are an ordered list; each item reads "7, cage". The viewing screen offers no "read all aloud" button and does not put the words in the accessibility announcement queue by itself. In the entry grid each slot is a labelled text field ("Word 10 of 24") with `autocapitalize="none"`, `autocomplete="off"`, `spellcheck="false"`; matching words are a listbox announced as "2 words match".
4. **Countdown.** `role="timer"`, not live; announced at 60 and 30 seconds and at expiry. Expiry never moves focus; "Show a new code" replaces the QR in place. There is no limit on how many codes can be shown (WCAG 2.2.1: the limit is a security need and a new code is one tap).
5. **Focus.** A sheet or dialog takes focus on its title; the first field is focused only on entry screens (94, 110, 127). Closing returns focus to the opener. After a step change in the four-step flow, focus goes to the new heading. On desktop: `role="dialog"`, `aria-modal`, focus trapped, Esc closes except while a publish that cannot be undone is running (reset, delete), where Esc is ignored and the button shows progress.
6. **Status.** The status row is a `role="status"` region. Changes between ST-2, ST-3 and ST-4 are not announced (they are frequent and not actionable); a change into a ● state is announced once.
7. **Colour.** The three looks of the status row differ by icon shape and words, not only colour. Red is used only on buttons that delete or unlink, with the words saying what they do. Text contrast is at least 4.5:1 in both themes.
8. **Targets** are at least 44 px (iOS) and 48 dp (Android); "No" on 107 is a full-size button.
9. **Checkboxes** (97, 125) are real checkboxes with the full sentence as label; the disabled button names the reason ("Tick the box above first", `a11y.tickFirst`).
10. **Reduced motion:** the spinner becomes a static "Working" icon and progress is the number.
11. **Text size:** every screen scrolls; the bottom bar un-pins at 200% text so it cannot cover content. The word grid falls to 2 columns.

## Y 8. Where the plan offer appears, and where it never appears

**It appears in exactly these places:**

1. The Sync entry page while sync is off and there is no plan (92, 93), reached only by the user tapping the Sync row in Settings.
2. The Plan page (120), reached from the Sync page: for renewing, and in grace and paused states.
3. After "Go back to the MyPrepstock relay" on a household with no plan.

The Settings row, the status row and the tab dot may say that a plan ended. They do not show prices or purchase buttons.

**It never appears:**

1. In front of, inside or after any v1 feature: Dashboard, Inventory, Scan and the add flow, Expiring, reminders and notification screens, kit review, go-bags, label check, Export and import, Print, onboarding.
2. As an interstitial, a launch screen, a banner, a card, a badge on another tab, a toast, a notification or an empty state.
3. In front of **linking a device** to a household that syncs, or **restoring** with a recovery code.
4. In front of the **recovery code** (viewing, printing, the kit-review check), the **device list**, **Stop syncing**, **Stop syncing and delete synced data**, **Reset sync**, or export. All of these work while the plan is in grace, paused or expired, because they protect data.
5. On the sync path of a household that uses its own relay (SYNC-151).
6. On iOS in any form other than In-App Purchase: no website price, Bitcoin, discount or checkout link, except the single storefront-gated row of Y 4.2 rule 4.
7. Next to the tip jar. Support MyPrepstock stays where it is, unlocks nothing and does not mention sync (D12).

No screen says or implies "coming soon". Family is absent, not greyed out.

## Y 9. Platform notes

1. **iOS.** Pushed pages inside the Settings tab for the Sync page, Plan and Advanced; the four-step flow, linking and restore are full-screen modals with a close button; confirmations are sheets. Subscription management opens the system screen.
2. **Android** (93, 106). Material 3 structure with the same tokens: top app bar, 16 px cards, filled and tonal buttons, dialogs for confirmations, outlined text fields. No Play Services dependency in any call (SYNC-44).
3. **Desktop web** (111), from 768 px, per `desktop-web.md` §4.6 rule 5: Sync is a section of the two-pane Settings; every sheet and full-screen flow above becomes a centred dialog (560 px; 720 px for the recovery code, with the words in four columns and the QR beside them); action sheets become popover menus; each dialog is a URL (`?dialog=sync-link` and so on). The web app as the linked device uses the webcam scan of the add dialog, off by default, with "Enter the code as text" first.
4. **Web only:** `link.new.webStorage` on linking; "Show" instead of a device unlock on the recovery code; the join safety copy is a download.

## Y 10. Differences from the spec's draft texts

The state texts in the sync spec, section 10, are "drafts for the designer". Changes made here:

| State | Draft | Here | Why |
|---|---|---|---|
| ST-5 | "Cannot reach the relay / data missing" | title "Sync has not worked since {when}" | no "relay" in the main path; the own-relay address is a second line |
| ST-7 | one sentence | title "Update needed" + the sentence | every row has a short title |
| ST-8 | one sentence | title "Check the date and time" + the sentence | same |
| ST-10 | "…the limit for this relay." | "Your synced data is full" + the limit and what helps | no "relay"; says what to do |
| ST-12 | "Finish saving your recovery code to start syncing." | split into title and body | same |
| ST-14 | one sentence | adds why, and that everything else works | answers the obvious question |
| SYNC-54 | "Does your other device show 758 655?" | heading "Does your other device show this number?" with the digits below | large digits, read out one by one |
| SYNC-44 | Print | "Add to printed checklist" | the action opens Print with the switch on; it does not print |

Texts marked **exact** in Y 4 are unchanged.

## Y 11. Test list for S8

Each item is a test S8 must add. "Reachable" means a test can put the app in that state and assert the screen.

**Entry and plan**
1. Sync off, no plan: iOS shows the two products with StoreKit prices, Restore purchases, I have a code, Terms and Privacy; the trial line only when the offer is available; products failing to load shows the retry state.
2. iOS build: no string or link on any sync screen contains a website price, "Bitcoin", "BTC" or the checkout URL, on a non-US, non-EU storefront. With a US or EU storefront the one website row appears.
3. Android and web: "Enter a code" and "Buy a code" present; "Buy a code" opens the external browser; no StoreKit call.
4. Only Personal is offered.
5. Code entry: paste with spaces, lower case and hyphens normalises; each `error` word of SYNC-141 shows its line; offline shows `code.error.offline`.
6. Link this device and Restore are reachable with no plan and make no entitlement request.
7. Own relay: turning sync on makes no entitlement request and shows no purchase screen (SYNC-151).
8. Paywall placement: a scripted walk through every v1 screen and every row of Y 8 "never appears" finds no purchase button and no price.

**Recovery code**
9. The warning strings equal SYNC-46 in `en`; the button is disabled until the box is ticked; the same screen follows Reset and device removal.
10. 24 words render in order with numbers; `translate="no"`; the QR decodes to `MPSR1:` plus the vector value for the test secret.
11. Each save offer runs its platform route (recorded per platform, SYNC-44); none of them skips the two-word check.
12. Two-word check: positions are random; a wrong word shows `check.wrong`; "Start syncing" enables only when both are right; scanning the QR passes; no upload happens before it passes (SYNC-45).
13. Leaving after the code was shown gives ST-12 and the dot; "Continue" returns to the code.
14. Viewing later asks for the device unlock on native and a "Show" tap on web; the words are not in the DOM before that.
15. Print: the switch is absent with sync off, off by default with sync on; switched on, the last page matches SYNC-47 and the share step shows `print.shareWarning`; own relay prints the address.
16. Kit review started with sync on has the `recoveryCode` check after `essentials`; one in progress when sync is switched on does not gain it.

**Linking**
17. New device: QR decodes to `MPSP1:`; countdown reaches zero and offers a new code with a new token; copy as text works.
18. Linked device: scan and paste both lead to the confirmation; nothing is published before "Add device"; an old code, a recovery code and garbage each show their line.
19. Both confirmations show the same six digits for the vector inputs (`758 655`), with the accessible name as separate digits.
20. "No", a timeout, a second answer and a 10-minute-old code each give ST-13 with their reason and leave no secret on the new device.
21. Success: the new device shows the list including itself; the other shows the toast.
22. Web app as the new device at 1440 and at 390; `navigator.storage.persist()` is called; a second tab does not start a second engine.
23. The scanner's QR mode reads both formats and the camera-denied state keeps "Enter the code as text".

**Joining and restoring**
24. Non-empty new device: the safety copy exists before the question; default is "Use the household's data"; each choice gives the result of SYNC-114 (P10); a failed safety copy abandons the link.
25. Empty device and re-link after a reset: no question.
26. Restore by QR and by words; word completion; paste of 24 words; unknown word; bad checksum; own-relay field.
27. Retired code shows the replaced date; deleted mailbox and unknown code show the plain form (ST-11); nothing local changes.

**Status and states**
28. Every state of Y 5 is reachable and shows its title, body, look and button; ● states set the tab dot and the Settings row tag; the others do not.
29. Offline (ST-4): no toast, banner or badge anywhere; all ten v1 offline flows pass with sync on and the network off.
30. No sync state ever opens a dialog or a notification except as the direct result of a user action (SYNC-183).
31. ST-15: a negative sum shows the card on the item and the tag in Inventory; saving a count clears both.

**Devices, plan, advanced**
32. Rename from another device arrives; 0 and 41 characters are refused.
33. Remove a device runs the reset, shows the new code flow, and the removed device shows ST-9 at its next sync with its data intact.
34. Grace shows both dates and the dot; expiry pauses with local edits still possible and counted; renewal resumes without user action and shows the count sent.
35. While paused: recovery code, device list, export, print, Stop syncing and delete synced data all work.
36. Own relay: `wss://` check, failed address, the open-relay warning once, switching back with and without a plan.
37. Reset sync: confirmation names the other devices; offline disables it; an interrupted reset resumes (SYNC-184).
38. Stop on this device removes the secrets and keeps the data; Stop and delete needs the checkbox, empties the mailbox and leaves local data; "Delete all data" on a synced device stops sync first (SYNC-166).

**Across**
39. `en` and `pt-PT` complete for the `sync` namespace (parity test); no hard-coded string in the sync screens.
40. Layout check (`findProblems()`) on every sync screen at 320, 390 and 412 wide, 1024 and 1440, in `en`, `de`, `ru`, `ja` and the pseudo-locale, light and dark.
41. Accessibility: axe passes on every screen; the keyboard-only path completes turn-on, linking by text, restore by words and reset on desktop; focus returns to the opener after each dialog.
42. No secret (words, code, household secret) appears in a URL, a log line, React state dumps, the share cache or a notification.

## Y 12. Owner decisions (1 Dec 2026)

The owner approved the design and every recommendation below. They are binding for S8.

| # | Question | Recommendation |
|---|---|---|
| 1 | **Which plans are sold in phase 1?** ADR-0011 has Personal and Family, but family sharing is phase 2. Selling Family before invites exist would be a paid "coming soon". | **Sell Personal only** until phase 2 ships; then add Family to the same screen with an upgrade path. The canvas shows Personal only. |
| 2 | **The 14-day free trial on iOS** is "suggested" in ADR-0011. | **Yes, on the yearly plan only.** It lets a household link a second device and see it work before paying. Website codes have no trial; the refund policy covers them. |
| 3 | **May the Android and web app show the website prices** (card and Bitcoin) on the entry page? The text is bundled, so a price change needs an app update. | **Yes.** Leaving the app to learn the price feels evasive. Keep both amounts in one constant, checked at each release, and let the website be the final word. Never on iOS. |
| 4 | **Where does the safety copy made before joining go, and how is it brought back?** SYNC-114 writes it but no screen offers it. | List it in Settings › Export and import as "Copy from before sync, {date}" with Restore and Delete, kept for 30 days. Without this the copy is a promise nobody can use. |
| 5 | **Should the Welcome screen of a fresh install offer "Restore with recovery code"?** A new phone otherwise goes through onboarding first. | **Yes**, as one quiet text link under the main button ("I already use MyPrepstock"), leading to 126. It shows no price and no plan. It changes an approved v1 artboard, so it needs this approval. |
| 6 | **The pt-PT wording of the recovery warning** (artboard 98, Y 4.5). | Approve as drawn, or edit it; it then becomes exact text like the English. |
| 7 | **The website link on iOS for US and EU storefronts** (D13): at the first sync release, or later? The EU needs Apple's link entitlement, a disclosure sheet and pays a commission. | **US at launch** if the court ruling still stands on that day; **EU later**, once sales show it is worth the paperwork. The screen works with or without the row. |

Two decisions taken here that the owner may want to know, with no action needed: the purchase or code is checked **before** the recovery steps (Y 3), and removing a device and "Reset sync" are the same action under two names, each explained where it is offered (Y 4.13, Y 4.16).
