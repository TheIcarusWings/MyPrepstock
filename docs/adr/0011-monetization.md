# ADR-0011: Monetization: free local app, paid sync and family sharing

**Status:** accepted by the owner, 27 Nov 2026. The points left in section 7 are still open. **Nothing is built yet.**

**Related:** ADR-0010 (sync research, branch `sync-spike`, proposed). ADR-0010 is the technical
basis for the paid features here; this record decides how they are paid for.

---

## 1. Decisions (owner)

> "Using the app.myprepstock.com way, with no sync, and everything stored locally is still free.
> But the iOS and Android app should be a freemium where you can install and also add your storage
> and save everything local in the device, but having cloud sync in multiple devices is a paid
> subscription. Sharing with family members is also paid."

| # | Decision | Date |
|---|---|---|
| D1 | Every v1 feature, with all data stored on the device, stays **free** on the web app, iOS and Android, with no account. | 27 Nov 2026 |
| D2 | **Sync between devices** and **family sharing** are paid. | 27 Nov 2026 |
| D3 | Two plans, starting from the proposed prices (section 3). | 27 Nov 2026 |
| D4 | Card payments outside the App Store go through **Stripe**. | 27 Nov 2026 |
| D5 | A paying household may also link the **web app** (e.g. on a Mac) as one of its devices. The free web app stays local only. | 27 Nov 2026 |
| D6 | **Bitcoin is accepted, with a discount** to encourage it. | 27 Nov 2026 |
| D7 | Website, web app, sync relay and checkout move from Vercel to the owner's **Hetzner VPS in the EU, managed with Coolify** (instead of Vercel Pro). | 27 Nov 2026 |
| D8 | No private information in the repo. Non-secret server details live as `MPS_*` variables in the owner's personal cloud environment; secrets never go there (section 6). | 27 Nov 2026 |
| D9 | Card payments use **Stripe Managed Payments** (Stripe handles VAT). The owner sets up the account later. | 27 Nov 2026 |
| D10 | The **Bitcoin discount is 15%**. | 27 Nov 2026 |
| D11 | The BTCPay invoice page is served on **`pay.myprepstock.com`** (added to the shared BTCPay with the owner's approval, given here). | 27 Nov 2026 |
| D12 | Keep the iOS tip jar and the Android donation link until the paid plans launch, then remove the tip jar. | 27 Nov 2026 |
| D13 | **App Store prices are about 30% above the website card price**, to cover Apple's fee. Where Apple allows it (US and EU storefronts), the iOS app links to the cheaper website checkout. | 27 Nov 2026 |
| D14 | **Lightning payments as soon as possible**, not later. | 27 Nov 2026 |

| | Web app (app.myprepstock.com) | iOS app | Android app (Zapstore) |
|---|---|---|---|
| Inventory, dashboard, scanning, expiry reminders, go-bag, label check, batches, checklist, JSON export/import | **Free** | **Free** | **Free** |
| Data stored locally on the device | Free | Free | Free |
| Sync between your own devices | **Paid** (as a device of a paying household) | **Paid** | **Paid** |
| Family sharing (several people, one household) | **Paid** (same) | **Paid** | **Paid** |

## 2. Why this model

- **It charges for a service, not for code.** The app is GPL-3.0-only, so anyone can build it with
  a paywall removed. The relay server, its backups and its upkeep cost real money (about €3 to
  €9 a month, ADR-0010) and cannot be copied by forking. A fork can run its own relay; that is
  allowed and fine.
- **Safety features stay free.** Knowing what you have and when it expires is never behind a
  paywall.
- **It fits "no account".** Sync uses QR pairing and device keys (ADR-0010 option B). Payment is
  tied to a store purchase or an activation code, never to an email held by the app.

### Options considered

| Option | Verdict |
|---|---|
| Everything free, tips only (today) | Kept until the paid plans launch (D12), but it will not reliably cover the sync server. |
| Paid upfront app | Rejected: blocks the people who most need it, and a GPL build is free anyway. |
| One-time "supporter" unlock of app features | Rejected: locks safety features and is trivially removed in a fork. |
| **Free app + paid sync and family** | **Chosen.** |
| Ads / affiliate links | Rejected: breaks "no tracking" and "Data Not Collected". |
| Grants, civil-protection or NGO partnerships | Not excluded; can run alongside. Not decided here. |

## 3. Plans and prices

Starting prices (D3, D10, D13). The website card price is the base. App Store prices are about 30%
higher, rounded to Apple's price points; the owner can change any price before launch.

| Plan | Who | Website, card (Stripe) | Website, Bitcoin (15% off) | iOS In-App Purchase (about +30%) |
|---|---|---|---|---|
| **Personal** | 1 person, all their devices | €14.99 / year | €12.74 / year | €2.99 / month or €19.99 / year |
| **Family** | up to 6 people, one household | €24.99 / year | €21.24 / year | €3.99 / month or €32.99 / year |

- **Apple's fee is 15%, not 30%,** for Small Business Program members, and for every subscription
  after its first year. Keeping the owner's net equal needs only about +18%. The +30% is the
  owner's choice (D13): iPhone buyers pay for the convenience, and the website stays the cheapest
  way to pay.
- There is no monthly option on the website: website codes are yearly.

- **The subscription belongs to the household (sync group), not to a device.** One person pays;
  others join free by scanning an invite QR code, on any platform.
- **BTC discount: 15%** (D10). Reason: Bitcoin through a self-hosted BTCPay
  Server costs almost nothing per payment, while card payments through Stripe Managed Payments cost
  about 3.5% plus card fees. Discounts for a payment method are allowed in the EU; surcharges on
  consumer cards are not.
- Suggested: a 14-day free trial on iOS (an App Store introductory offer).
- When a plan ends: sync stops; every device keeps its full local data and keeps working. Nothing
  is deleted on the device. Server data is kept for 90 days, then removed.

## 4. How payment works without an account

### 4.1 iOS: Apple In-App Purchase

- Auto-renewable subscriptions in one subscription group, through StoreKit. Apple is the seller
  and handles VAT.
- Commission: 15% under the App Store Small Business Program (owner to enrol). The EU terms changed
  on 1 Oct 2026 and keep the 15% rate for Small Business Program members. Check the current
  developer docs before setting prices.
- No account: StoreKit gives the device a signed transaction (JWS). The relay checks Apple's
  signature and the expiry date, then lets that household sync.
- **Codes bought on the website also work in the iOS app.** App Review guideline 3.1.3(b),
  "multiplatform services", allows access to a subscription bought elsewhere, **as long as the same
  plan is also sold as an In-App Purchase in the app**.
- **The iOS app must not mention the website price, the Bitcoin option or the BTC discount**, and
  must not link to the checkout (guideline 3.1.1; anti-steering), **except where Apple allows it
  (D13):**
  - **US storefront:** apps may link to an outside purchase. A court has barred Apple from charging
    a commission on those purchases for now; the Supreme Court has agreed to hear Apple's appeal,
    so this can change. Check the state at implementation time.
  - **EU storefronts:** link-outs are allowed under Apple's alternative terms, which cost a
    commission on those web sales (reported as 10% for Small Business Program members since
    1 Oct 2026) and need Apple's EU link entitlement and a disclosure sheet.
  - **Everywhere else:** no link and no mention of other prices.
  - The link shows the website price; whether the in-app text may also mention the Bitcoin
    discount is checked against Apple's current wording for each storefront.
- App Review rules for subscriptions (guideline 3.1.2): a **Restore Purchases** button; price,
  period and contents shown clearly before purchase; links to the **Terms of Use (EULA)** and
  **Privacy Policy** in the app and in the App Store metadata; the paid feature fully working at
  submission (no "coming soon", guidelines 2.1 and 4.2).

### 4.2 Website checkout: Android, web app, and anyone who prefers it

Android (Zapstore) has no store payment system, and the web app is not in a store. Both get a
**"Buy a code" link to the checkout on myprepstock.com**, which shows card and Bitcoin side by side
with the BTC discount. The buyer receives an **activation code** and enters it in the app. The code
activates one household for one year; renewing means buying a new code (no recurring billing to
run).

**Card: Stripe (D4).** Recommended product: **Stripe Managed Payments**, where Stripe is the
merchant of record and handles VAT for the countries it covers (D9). Stripe lists Portugal as a
supported seller location. Fee: about 3.5% on top of standard card processing. Plain Stripe
Payments was rejected: cheaper, but it makes the owner responsible for EU VAT/OSS on every sale. The checkout needs an email for Stripe's receipt; it stays with Stripe and is never
linked to the household or sent to the relay.

**Bitcoin (D6): the owner's existing self-hosted BTCPay Server** (open source, no middleman, no
extra fees). MyPrepstock gets its **own store** in that instance, with its own wallet and webhook,
so its payments and accounting stay separate. No second BTCPay or Bitcoin node is needed.
- Showing a MyPrepstock domain on the invoice page (e.g. `pay.myprepstock.com`) changes a shared,
  live service; the owner approved it (D11). The change is made from the owner's Mac.
- **Watch-only wallet:** BTCPay holds only the owner's extended *public* key (xpub). The private
  keys stay in the owner's own wallet and never touch the server, the repo or a Claude session.
- **Lightning, as soon as possible (D14),** for the MyPrepstock store only, without running a
  Lightning node. Options (status to check at setup; plugins move fast):
  | Option | Keys | Notes |
  |---|---|---|
  | **Blink plugin with a non-custodial Spark account** | Stay in the owner's Blink wallet; the store connects with only a Lightning address | Recommended: nothing secret on the shared server. Needs Blink plugin 1.1.0+ and BTCPay 2.4.2+. |
  | Alby Hub over Nostr Wallet Connect (NWC) | In Alby Hub; BTCPay stores an NWC connection secret | Good if the owner already runs Alby Hub. The owner pastes the secret into BTCPay. |
  | Breez plugin (beta) | The seed phrase is stored on the BTCPay server | Not recommended on a shared server. |
  | Boltz plugin (beta) | Swaps Lightning to on-chain | An option if the others do not fit. |
  The owner sets it up from their Mac; no seed, connection secret or API key goes in the repo, the
  chat or the cloud environment.
- No email needed: the code is shown on the paid invoice page.
- Bitcoin payments have **no merchant of record**: the owner is the seller, so VAT, invoicing and
  income tax on those sales are the owner's (section 6).

### 4.3 The relay checks entitlement

A household may sync if it presents either a valid Apple signed transaction or a valid, unexpired
activation code. The relay stores only the code's hash, the plan and the expiry date: no email, no
name, no payment data.

## 5. Consequences

1. **`CLAUDE.md` must change:** "Sync/backup is opt-in and NOT in v1" becomes "Sync is a paid,
   opt-in, account-free feature (ADR-0011), built after v1".
2. **Sync must be built first** (ADR-0010 phases 1 and 2, about 16 tasks; the hardest work so far).
   Nothing is sold until sync works end to end.
3. **Privacy:** the App Store privacy label changes to at least "Purchases" (handled by Apple) and
   probably "Data Not Linked to You: User Content" for users who turn sync on. The privacy policy
   gets sync, Stripe and BTCPay sections.
4. **Hosting: Hetzner VPS with Coolify (D7).** Vercel Hobby allows non-commercial use only, so the
   move must be finished before any checkout goes live. One server then hosts the website, the web
   app, the sync relay, the checkout and BTCPay, all in the EU.
   - The server also runs other services. New MyPrepstock services follow the owner's server
     conventions, which are kept in the cloud environment, not in this repo (section 6).
   - HTTPS: certificates are issued and renewed automatically once the DNS record resolves. The
     owner adds the DNS records; the task tells them exactly which.
   - Automatic backups (owner rule for anything served): relay and checkout data are dumped nightly
     and copied off the server automatically. A copy that only lives on the same server is not a
     backup. A restore is tested once. The website and web app are static builds from Git and can
     be rebuilt.
   - Monitoring: add the new sites and the relay to the owner's uptime monitor.
   - Shared, live services are not restarted or reconfigured without the owner's approval.
   - The PWA's cache headers must behave as on Vercel (no long cache on `index.html` and `sw.js`),
     or users get stuck on an old version.
   - Upkeep moves to the owner: OS and Coolify updates, firewall, uptime check. One server is one
     point of failure; the app works offline, so an outage only affects sync, purchases and the
     website.
   - The rule "no donation asks on Vercel-hosted pages" no longer applies once the move is done.
5. **GPL:** the paid feature is the hosted service. Sync source code stays GPL and public.

## 6. Secrets, server access, tax

**Server access (D8).** The server is not reachable over SSH from cloud sessions. Server work runs
in a session on the owner's Mac, or as runbooks the owner applies. **No private information
(addresses, hostnames, server layout, conventions, backup locations) goes in this repo.** Non-secret
private details live as environment variables of the owner's personal cloud environment
(`MPS_*`), which sessions read when writing compose files and runbooks.

VPS passwords, SSH keys, the Coolify API token, Stripe secret keys and the
BTCPay API key are **not** put in the cloud session's environment variables or in the chat.
Reasons: `CLAUDE.md` forbids handling secrets; cloud environment variables are stored in plain text
and visible to every session on that environment; and full server access from an automated session
is far more power than the work needs. Instead:
- Coolify deploys from GitHub when a branch is merged, so no session needs server access to ship.
- Sessions prepare Dockerfiles, Coolify settings, cache headers and step-by-step runbooks in the
  repo; the owner applies the server-side steps.
- Secrets (Stripe secret key, BTCPay API key, relay settings) are entered by the owner in Coolify's
  own environment-variable screen on the server.
- If the owner later wants a session to call one API directly, the cloud environment's network
  secrets inject a scoped token into requests without the session ever seeing it. Even then, use a
  read-only or narrowly scoped token, never root or SSH access.

**Tax and legal (owner, with an accountant; not advice):**
- a sole-trader activity (atividade aberta) for App Store payouts, Stripe and Bitcoin sales;
- the article 53 VAT exemption (limit reported as €15,000 in 2026) and how App Store, Stripe
  Managed Payments and direct Bitcoin sales count towards it;
- Bitcoin sales: the owner is the seller, so the invoice, VAT (including the EU €10,000
  cross-border threshold and OSS) and the euro value at the moment of payment for income tax;
- the EU DSA "trader" status on the App Store (address and phone on the EU product page);
- Terms of Use, a refund policy, and the 14-day EU withdrawal right for digital services (the
  checkout asks for consent to start immediately).

## 7. Open questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q4 | Allow "use your own relay" free in the store builds? A household that runs its own Nostr relay (a home server such as Umbrel or Start9, a community group, a municipality) types its address in an advanced setting, and its encrypted sync data goes there instead of to the MyPrepstock relay, without a plan. | Yes. It is GPL, so a fork could add it anyway; few people will use it; it builds trust with the privacy-minded users the app targets; and organisations that self-host are a lead for paid support later. |

## 8. Task briefs for the coordinator

Order matters: nothing is sold before working sync. Tasks 0, 1 and 2 can start now.

0. **Lightning on the MyPrepstock BTCPay store (D14), as soon as possible (Opus, runbook only).**
   A step-by-step runbook for the owner: create the MyPrepstock store, add `pay.myprepstock.com`
   (D11), install and connect the Blink plugin with a non-custodial Spark account (or the chosen
   option in section 4.2), and test a small on-chain and Lightning payment. Before acting, read the
   installed BTCPay version and the plugin's current requirements. The owner runs it from their Mac;
   the session never sees seeds, connection secrets or API keys.

1. **Move hosting to the VPS with Coolify (Opus).** Deploy `site/` and the PWA build from GitHub as
   static sites in Coolify; cache headers for `index.html`, `sw.js` and hashed assets; HTTPS for
   myprepstock.com and app.myprepstock.com; check that the PWA installs, works offline and updates.
   Stage on temporary subdomains first; the owner switches DNS and removes the Vercel projects.
   Files are written from the `MPS_*` environment variables (section 6); server steps run in a
   session on the owner's Mac or by the owner. Read-only checks first; ask before touching any
   shared service.
2. **Sync, ADR-0010 phases 1 and 2,** once the owner approves ADR-0010's section 11. Opus for merge
   logic and encryption; Fable for review.
3. **Entitlement on the relay (Opus):** accept a household with a valid Apple JWS transaction
   (checked against Apple's root certificate, not expired, not refunded) or a valid activation
   code (store only its hash, plan and expiry). Tests for expired, refunded and reused codes.
4. **iOS subscriptions (Opus):** products `com.myprepstock.app.sync.personal.monthly`,
   `.personal.yearly`, `.family.monthly`, `.family.yearly` in one group; 14-day introductory
   offer; purchase screen; Restore Purchases; "I have a code" entry; EULA and privacy links;
   `.storekit` test file; no mention of the website price or Bitcoin. i18n in all 10 languages
   (`en` and `pt-PT` first).
5. **Website checkout (Opus):** a page on myprepstock.com with both plans, card (Stripe Checkout)
   and Bitcoin (BTCPay invoice) with the discount shown; issues an activation code on payment
   (Stripe webhook / BTCPay webhook → relay). A new MyPrepstock store in the existing BTCPay; the
   owner creates it and enters the watch-only xpub there (the xpub goes nowhere else).
   The owner creates the Stripe and BTCPay accounts and enters their keys in Coolify; no keys in
   the repo or the chat.
6. **Android and web app "Buy a code" / "Enter code" screens (Sonnet).**
   On iOS, the same "Buy on the website" link only on the US and EU storefronts (D13), with the
   storefront check done in the app.
7. **Paywall and checkout design (Fable):** the plan screen, the "Sync with another device" entry
   for free users, the checkout page, and the store listing text (subscription terms in all
   languages).
8. **Docs (Sonnet):** update `CLAUDE.md`, the privacy policy, `docs/release/app-store.md` (privacy
   label, subscription metadata), `docs/plan/README.md` section 2 (hosting) and the store
   descriptions.
