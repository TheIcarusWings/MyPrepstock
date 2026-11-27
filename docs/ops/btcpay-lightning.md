# Runbook: the MyPrepstock BTCPay store with Lightning

**For:** the owner, working from their Mac in the BTCPay web UI and their own terminal.
**Implements:** ADR-0011 section 8, Task 0 (decisions D6, D10, D11, D14; sections 4.2 and 6).
**Facts checked:** 27 Nov 2026. See [Sources](#sources). Plugins move fast: re-check section 1 on the day.

This runbook builds nothing. It sets up the BTCPay side so the website checkout (Task 5) can use it
later. Nothing is sold until sync works (ADR-0011 section 5).

## Rules for the whole runbook

- **Secrets stay in BTCPay or in your own wallets.** Never paste a seed, an xpub, an NWC string, an
  API key or a webhook secret into the repo, a chat, an issue or the cloud environment.
- **The BTCPay instance is shared.** Other stores and services depend on it. Change only what a
  step says. Take a fresh backup before any server-level change (update, plugin install, new host).
- **No private details in the repo.** This file uses placeholders: `<your BTCPay URL>` is the
  address you already use to log in to BTCPay.
- **Restarts affect every store.** Updating BTCPay, installing a plugin and adding a host restart
  it. Do these at a quiet time.

## 0. What you need

- An admin login for `<your BTCPay URL>`.
- Your hardware wallet (or the wallet software that holds your Bitcoin keys).
- Access to the DNS zone of `myprepstock.com`.
- For Lightning: the Blink app on your phone (recommended), or a running Alby Hub (alternative).
- A Lightning wallet and an on-chain wallet with a few euros, to pay the test invoices.

## 1. Pre-flight checks

### 1.1 Read your BTCPay version

1. Log in to `<your BTCPay URL>` as a server admin.
2. Look at the **page footer, bottom right**. It shows the version, for example `v2.4.7`.
3. If you do not see it, open **Server Settings** > **Maintenance**. A newer version is also
   announced in the notifications bell.

Write the version down.

### 1.2 Read your plugin versions

1. Click the **Plugins** icon in the top-right menu.
2. Select **Installed Plugins**. Note each plugin and its version.
3. Note especially **Blink**, **Nostr** (this one provides NWC) and **Breez / Greenlight** if any
   of them are already installed. Other stores may rely on them.

### 1.3 Security gate (do this before anything else)

In early November 2026 the BTCPay project reported hot wallets drained on outdated instances. Press
reports quote the project: the attacker got admin access on versions **before 2.4.2**, and there
were "no credible reports of hot wallet drains for users running the latest 2.4.7 release". The
reports also say 2.4.7 fixed a critical flaw disclosed on 29 Oct 2026.

| Your version | What to do |
|---|---|
| **2.4.1 or older** | **Stop here.** Read BTCPay's own advisory (blog.btcpayserver.org) and follow it first. It asked operators of old versions to take instances offline and consider a fresh server, and to treat any hot-wallet seed on that server as exposed. Do not add the MyPrepstock store until that is done. |
| **2.4.2 to 2.4.6** | Update to the latest release (section 1.5) before continuing. |
| **2.4.7 or newer** | Continue. |

The MyPrepstock store never uses a hot wallet (section 3). That limits what an attacker on the
server could take from this store.

### 1.4 Current requirements of the Blink plugin

| Item | Requirement | Source |
|---|---|---|
| Non-custodial (Spark) support | Blink plugin **1.1.0 or later** | Blink developer docs and blog, as quoted in search results (pages not reachable from this session, 27 Nov 2026); confirmed by the plugin source: Spark support was added in commit `9fa3a9b`, 15 Jul 2026, at version 1.1.0 |
| BTCPay version for Spark, per Blink | **2.4.2 or later** | Blink blog, as quoted in search results (27 Nov 2026) |
| BTCPay version for the **current** plugin | **2.4.7 or later** | Plugin source, `BlinkPlugin.cs` on `master` (commit `a7becc2`, 18 Nov 2026): Blink **1.1.4** declares `>=2.4.7`. Changed in commit `1854216`, 29 Oct 2026 |
| Network | Mainnet only for Spark accounts | Plugin README |
| What Spark mode can do | Receive only. No sending, balance or channels | Plugin README |

So the brief's numbers (1.1.0+ and 2.4.2+) are the minimum for Spark support. The newest plugin
(1.1.4) needs **BTCPay 2.4.7+**. On 2.4.2 to 2.4.6 the plugin directory would offer only an older
1.1.x build. Together with 1.3, the answer is the same: **be on 2.4.7 or newer, then install the
newest Blink version the directory offers (1.1.4 or later).**

The public plugin directory (plugin-builder.btcpayserver.org) could not be reached from this session.
Your own BTCPay plugin directory shows the authoritative version list for your server: use it.

The latest BTCPay release tag on GitHub on 27 Nov 2026 is **v2.4.7**.

### 1.5 Update BTCPay safely (only if 1.3 says so)

1. **Back up first**, with the method you already use for this server. Confirm the backup finished
   and that a copy exists off the server. A copy only on the same server is not a backup.
   - Official docker deployment: BTCPay's backup guide,
     <https://docs.btcpayserver.org/Docker/backup-restore/>.
   - Coolify: back up the BTCPay service's database and volumes the way Coolify does for your other
     services.
2. Pick a quiet time. The update restarts BTCPay for every store.
3. Update with the method that matches how BTCPay was installed:
   - **Official docker deployment (btcpayserver-docker):** in the UI, **Server Settings** >
     **Maintenance** > **Update**. Or over SSH, as in BTCPay's docs
     (<https://docs.btcpayserver.org/FAQ/ServerSettings/#how-to-update-btcpay-server> and
     <https://docs.btcpayserver.org/Docker/updating/>).
   - **Coolify service:** the UI update button may not apply, because Coolify manages the container
     image. Change the image tag to the new release in the service settings in Coolify and redeploy,
     following Coolify's docs for your setup. Do not guess paths or edit files you have not checked.
4. After the restart, check the footer shows the new version.
5. Open each existing store briefly. Check its dashboard loads and its wallet still syncs.

## 2. Create the store "MyPrepstock"

A separate store keeps MyPrepstock's wallet, invoices, webhook and reports apart from your other
stores (ADR-0011 4.2).

1. Click the **store selector** at the top of the left menu > **Create Store**.
2. **Store name:** `MyPrepstock`.
3. **Default currency:** `EUR`. Prices are set in euros; BTCPay converts at invoice time.
4. **Preferred price source:** keep the default unless your other stores use a source you trust
   more. It sets the EUR to BTC rate.
5. Click **Create**.
6. Open **Settings** (store settings) > **General** (in some versions the payment fields sit under
   a **Payment** section or tab). Set:

| Setting | Recommended | Why |
|---|---|---|
| Invoice expires if the full amount has not been paid after ... minutes | **15** (the default) | Locks the BTC rate briefly; long enough to pay by Lightning or on-chain. |
| Payment invalid if transactions fail to confirm ... minutes after invoice expiration | keep the default | Protects against rate gaming with stuck transactions. |
| Consider the invoice paid even if the paid amount is ... % less than expected | **0** | Codes are cheap; ask the buyer to pay the exact amount. |
| Allow anyone to create invoice | **off** | Only the website checkout (with its own API key, Task 5) creates invoices. |

7. Click **Save**.

The **speed policy** (when an on-chain payment counts as settled) is set in the wallet's settings
after section 3:

| Setting | Recommended | Why |
|---|---|---|
| Consider the invoice settled when the payment transaction... | **Has at least 1 confirmation** | An activation code cannot be taken back, so wait for one block. Lightning settles at once anyway, so most buyers will not wait. BTCPay already waits 1 confirmation for RBF-flagged transactions in 0-conf mode. |

You may choose 0 confirmations later for a faster on-chain experience. The amounts are small
(about €13 to €21), so the double-spend risk is small, but it is your call.

## 3. On-chain wallet for the store (watch-only)

BTCPay holds only an extended **public** key. Your private keys never touch the server.

**Use a new account, not an xpub another store already uses.** BTCPay's docs note that two stores
with the same xpub stay "in sync". A separate account (for example account index 1 instead of 0 on
your hardware wallet) keeps MyPrepstock's payments and accounting apart.

1. On your Mac, open your hardware wallet's companion software (for example Sparrow, or BTCPay's
   own hardware wallet integration, BTCPay Vault). Create or select a **new account** for
   MyPrepstock. Use native SegWit (`m/84'/0'/n'`) unless you have a reason not to.
2. Verify the wallet's first receive address **on the hardware wallet screen**, not just on the Mac.
3. In BTCPay, select the **MyPrepstock** store > **Wallets** > **Bitcoin** > **Set up a wallet** >
   **Connect an existing wallet**.
4. Choose one:
   - **Connect hardware wallet** (BTCPay Vault). BTCPay reads the xpub from the device directly.
     Safest: you never copy the key by hand.
   - **Enter extended public key.** Paste the xpub (or zpub) from your wallet software into the
     BTCPay field only.
5. BTCPay shows the first addresses. **Compare the first address with your hardware wallet.** Only
   continue if they match.
6. Confirm. Do **not** choose "Create a new wallet" and do **not** enable a hot wallet: that would
   put a seed on the shared server.
7. Open **Wallets** > **Bitcoin** > **Settings** and set the speed policy from section 2.

About the xpub: it is not a secret that can spend, but it reveals every address and balance of that
account. Treat it as private. It goes into the BTCPay field and nowhere else: not the repo, the
chat or the `MPS_*` variables.

Hardware wallet practice: keep the seed on paper or metal, offline, never photographed or typed into
a computer. Use a passphrase if that is your normal setup, and note that the xpub then belongs to
the passphrase wallet. Test a small receive and spend before relying on the account.

## 4. Serve the checkout on `pay.myprepstock.com` (D11)

The invoice page will then show a MyPrepstock address. Order matters: **DNS first, then the host**.
BTCPay's docs warn that if an extra host has broken DNS, Let's Encrypt can fail to renew the
certificate for **every** domain, including your main BTCPay domain.

### 4.1 Find out how BTCPay is exposed

On your Mac, in Terminal:

```sh
dig +short CNAME <your BTCPay hostname>
dig +short A <your BTCPay hostname>
dig +short AAAA <your BTCPay hostname>
```

- **The CNAME line is empty and A shows an IP address:** BTCPay's hostname points straight at the
  server. Use an **A record** (and **AAAA** if there is one).
- **The CNAME line shows another hostname:** BTCPay's hostname is an alias (for example of a tunnel
  or dynamic DNS name). Use a **CNAME record** to the same target.
- **You use a Cloudflare Tunnel or similar:** add `pay.myprepstock.com` as a public hostname in the
  tunnel instead of a plain DNS record, following that service's docs.

### 4.2 Add the DNS record

In the DNS of `myprepstock.com`, add **one** of:

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `pay` | the same IPv4 address that BTCPay's hostname shows | 300 |
| AAAA | `pay` | the same IPv6 address, only if BTCPay's hostname has one | 300 |
| CNAME | `pay` | the same target that BTCPay's hostname shows | 300 |

If the DNS is on Cloudflare, start with the record set to **DNS only** (grey cloud), so the
certificate can be issued directly. Wait until this works:

```sh
dig +short pay.myprepstock.com
```

It must return the same address (or target) as BTCPay's hostname. Do not continue until it does.

### 4.3 Add the host to BTCPay

Back up first (section 1.5 step 1). Then use the method that matches the deployment.

**Official docker deployment (btcpayserver-docker).** BTCPay's docs use the
`BTCPAY_ADDITIONAL_HOSTS` setting and rerun the setup script
(<https://docs.btcpayserver.org/FAQ/Apps/>, "How to map a domain name to an app?").

1. SSH into the server from your Mac and become root, as in BTCPay's docs.
2. Read the current value first: `echo "$BTCPAY_ADDITIONAL_HOSTS"`. The new value **replaces** the
   old one, so keep any hosts already there.
3. Set it to the existing hosts plus the new one, comma separated, for example
   `export BTCPAY_ADDITIONAL_HOSTS="<existing hosts>,pay.myprepstock.com"` (with no existing hosts,
   just `pay.myprepstock.com`).
4. Run the setup script as BTCPay's docs show (`. btcpay-setup.sh -i`, in the btcpayserver-docker
   directory). This restarts BTCPay.

**Coolify.** Coolify's proxy (Traefik) handles hosts and certificates.

1. Open the BTCPay service (or application) in Coolify > the BTCPay container's **Domains** field.
2. Add `https://pay.myprepstock.com` after the existing domain, **comma separated**. Do not remove
   or change the existing domain.
3. Save and redeploy as Coolify asks. Coolify requests the certificate once DNS resolves.

Do not use **Server Settings** > **Policies** > "Map specific domains to specific apps" for this.
That maps a domain to a Point of Sale or Crowdfund app, which MyPrepstock does not use. Invoice pages
are served on any host BTCPay answers on.

### 4.4 Verify

```sh
curl -I https://pay.myprepstock.com
```

Expect an HTTP status line (`200` or a `302` redirect to the login page) and no certificate error.
Then check the certificate and that the main domain still works:

```sh
curl -vI https://pay.myprepstock.com 2>&1 | grep -iE "subject:|issuer:|expire"
curl -I <your BTCPay URL>
```

The subject must name `pay.myprepstock.com`; the issuer is normally Let's Encrypt. If the main URL
now fails, roll back at once (section 9).

## 5. Lightning without running a node (D14)

### 5.1 Recommended: the Blink plugin with a non-custodial (Spark) account

**What "non-custodial Spark" means, honestly:**
- Blink launched non-custodial accounts in June 2026, built on Spark, a Bitcoin layer 2.
- Your phone holds your key. Each Spark balance sits in a 2-of-2 output: one key is yours, the other
  is held jointly by the Spark operators. Blink cannot spend your funds alone, and cannot recover
  them for you if you lose your backup.
- **What you trust:** the operators to delete old key shares after each transfer, and to be online
  for transfers. If they go offline, Spark says you can still exit to the Bitcoin chain with
  pre-signed transactions. That exit can be costly for small amounts when fees are high, and
  independent reviewers (WalletScrutiny) flagged in 2026 that it was not yet verified in practice for
  all Spark wallets. Blink published a mainnet exit case study.
- It is far better than a custodial account, but it is not the same as a Lightning node you run.
  Keep the balance small and sweep it regularly to your hardware wallet.

**Why it fits a shared server:** in Spark mode the plugin connects with your **Lightning address
only**. There is no API key, no seed and no secret on the server. The plugin source says plainly
that sending "requires the wallet seed, which BTCPay never holds".

Limits to know (plugin README): receive only; mainnet only; payment detection by polling (a few
seconds); the payer's wallet shows "Pay to `<name>@blink.sv`", not "MyPrepstock". For that last
reason, consider a **dedicated Blink account** with a neutral username for MyPrepstock, so buyers do
not see your personal handle.

**Steps:**

1. **On your phone:** install Blink, create (or switch to) a **non-custodial** account. Blink's FAQ
   says switching is permanent.
2. **Back up the wallet in the app**, exactly as the app asks. Blink says the backup may include more
   than the 12 words. Write it down offline (paper or metal). Never photograph it, never type it on a
   computer, never send it to anyone. Blink support will never ask for it.
3. Note your **Lightning address** (`<name>@blink.sv`) shown in the app. It is public, not a secret.
4. **Install the plugin** (back up first; this restarts BTCPay for all stores):
   1. **Plugins** icon (top right) > **Plugin Directory**.
   2. Search **Blink**. Open it and check: author, source link (the Kukks/BTCPayServerPlugins
      repository) and supported BTCPay version.
   3. Select the newest version (**1.1.4 or later**), click **Install**, confirm.
   4. Click **Restart now** in the notice at the top. Wait for BTCPay to come back.
   5. **Plugins** > **Installed Plugins**: check Blink is listed with the version you chose.
   - Already installed in an older version? Update it from the same screen instead.
5. **Connect it to the MyPrepstock store only:**
   1. Select the **MyPrepstock** store > **Wallets** > **Lightning**.
   2. Choose **Use custom node**. (If Lightning is already set, open **Settings** > **Change
      connection** > **Use custom node**.)
   3. In the connection field, enter:
      `type=blink;ln-address=<name>@blink.sv;`
      The **Blink account setup** section on that page shows this same format.
   4. Click **Test connection**. Then **Save**.
   5. Make sure **LNURL** stays enabled in the Lightning settings. The plugin needs it for some
      invoices.
6. Do **not** use the custodial form with an `api-key=`. That would store a key on the shared server.

### 5.2 Alternative: Alby Hub over Nostr Wallet Connect (NWC)

Good if you already run Alby Hub. The keys stay in Alby Hub, but **BTCPay stores an NWC connection
secret**. Anyone with admin or server access to BTCPay can read it and use it within the permissions
you grant.

1. Install the **Nostr** plugin in BTCPay (as in 5.1 step 4; the current version is 1.1.23 and also
   needs BTCPay 2.4.7+). It adds the NWC connection type.
2. In Alby Hub: **Connections** > **BTCPay Server** > **Connect to BTCPay Server**. If Alby Hub lets
   you choose permissions, grant only what receiving needs (create and look up invoices), with **no
   payment permission and a budget of 0**.
3. Alby Hub shows a `nostr+walletconnect:` string. Copy it **straight into BTCPay**: MyPrepstock
   store > **Wallets** > **Lightning** > **Use custom node**, as `type=nwc;key=<the string>` (the
   bare string also works). **Test connection** > **Save**.
4. Clear the clipboard afterwards (copy any harmless text). Do not paste the string anywhere else.
5. If you ever think it leaked, delete that connection in Alby Hub. That revokes it.

### 5.3 Do not use the Breez plugin

It stores your wallet's **seed phrase in BTCPay's store settings** on the shared server (the plugin
source keeps a `Mnemonic` field), so anyone with access to the server could take the funds.

## 6. The 15% Bitcoin discount (D10)

**What BTCPay supports (checked 27 Nov 2026):** BTCPay has no store setting for "X% off when paying
with Bitcoin". Promo codes in its forms are a separate feature, and per-gateway discounts are a
feature of shop plugins (for example WooCommerce), not of BTCPay. BTCPay's own integration guide
says to give discounts by choosing the payment method and amount **when the integration creates the
invoice**.

**Recommendation: price Bitcoin invoices 15% lower in the website checkout (Task 5).**
- The MyPrepstock store only accepts Bitcoin (on-chain and Lightning), so **every** invoice it
  creates is a Bitcoin invoice. The checkout simply creates it at the Bitcoin price:
  **€12.74** (Personal) and **€21.24** (Family), from ADR-0011 section 3.
- Nothing to configure in BTCPay. The prices live in the website checkout, next to the card prices,
  so they are changed in one place.
- Show the discount on the checkout page ("15% off with Bitcoin"). Discounts for a payment method
  are allowed in the EU; surcharges on consumer cards are not (ADR-0011 section 3).

## 7. Test payments

Use small amounts. Lightning on the Spark account is mainnet only, so these are real payments.

### 7.1 Create the test invoices

1. MyPrepstock store > **Invoices** > **Create Invoice** (in some versions **+ Create invoice**).
2. **Amount:** `1`, **Currency:** `EUR`. Description: `Test`. Create.
3. Click the invoice link to open the checkout page.
4. **Change the host in the address bar** from your BTCPay hostname to `pay.myprepstock.com` and
   reload. The same invoice must load, with a valid padlock. (The website checkout will create
   invoices through `https://pay.myprepstock.com`; Task 5 checks that the links it gets back use
   that host.)

Make two invoices: one to pay on-chain, one to pay by Lightning.

### 7.2 On-chain test

1. On the checkout page choose **Bitcoin** (on-chain) and pay the exact amount from your wallet.
2. In **Invoices**, watch the status: **New** > **Processing** (seen in the mempool) > **Settled**
   (after 1 confirmation, per section 2).
3. Check the payment arrives in your hardware wallet's MyPrepstock account (same address).

### 7.3 Lightning test

1. On the second invoice choose **Lightning** and pay from any Lightning wallet.
2. The status should go **New** > **Settled** within seconds (the Spark mode polls).
3. Check the sats arrive in the Blink app.
4. Also test an **expired** invoice: create one, do not pay, and check it turns **Expired** after
   15 minutes.

If the Lightning invoice does not appear or does not settle: re-run **Test connection**, check the
Lightning address, and check the plugin version (section 1.4).

### 7.4 Webhook (not now)

The website checkout will learn about payments through a **BTCPay webhook** that issues the
activation code (ADR-0011 4.2 and Task 5). Do not create it yet. When Task 5 is ready:
- MyPrepstock store > **Settings** > **Webhooks** > **Create Webhook**, with the URL Task 5 gives you,
  events at least "Invoice settled".
- BTCPay shows a **webhook secret**. It is a secret: enter it in Coolify's environment-variable
  screen for the checkout service, nowhere else.
- Use **Send test webhook** and check the delivery log on that page.

### 7.5 Refunds

**On-chain refund** (BTCPay docs, "Refunds"):
1. **Invoices** > the invoice > **Details** > **Issue a refund**.
2. Choose the payment method and the amount (for example "the amount paid" or a custom euro amount).
3. BTCPay creates a refund link. Send it to the buyer; they enter their own address.
4. **Payouts** > select the payout > **Approve and send**.
5. Because the wallet is watch-only, BTCPay cannot sign. Sign with your hardware wallet (BTCPay
   Vault, or export the PSBT and sign in Sparrow), then broadcast.

**Lightning refund:** the Blink plugin cannot send in Spark mode. Pay the buyer's Lightning invoice or
address **from the Blink app** yourself, then mark the payout as paid in **Payouts**. (Or refund
on-chain as above.)

Practise one refund on your own €1 test invoice. Then **archive** the test invoices (invoice details >
**Archive**) so they do not mix with real sales.

## 8. What to tell the coordinator afterwards

Only non-secret facts. A short message like this is enough:

- the MyPrepstock store exists (yes/no);
- the BTCPay version (for example `2.4.7`);
- the Lightning option: Blink Spark, or Alby Hub NWC; and the plugin version;
- `pay.myprepstock.com` is live with a valid certificate (yes/no);
- the on-chain and Lightning tests settled, and a refund was tested (yes/no);
- the speed policy you chose (0 or 1 confirmation).

Per ADR-0011 D8, non-secret server facts that later sessions need go in your personal cloud
environment as `MPS_*` variables, set by you in the environment settings. Examples (your choice of
names): `MPS_BTCPAY_PUBLIC_HOST=pay.myprepstock.com`, `MPS_BTCPAY_VERSION`, `MPS_BTCPAY_LN_OPTION`.
The **store ID** is not a secret and Task 5 will need it, so it may go there too.

**Never** in `MPS_*`, the repo or the chat: the xpub, any seed or backup, the NWC string, a BTCPay
API key, the webhook secret, server IP addresses, SSH details or backup locations. Secrets live only
in BTCPay (and later in Coolify's own environment-variable screen for the checkout).

## 9. Rollback

Use the smallest step that fixes the problem.

| Problem | Rollback |
|---|---|
| Lightning misbehaves | MyPrepstock store > **Wallets** > **Lightning** > turn the payment method **off** (or **Settings** > remove the connection). On-chain keeps working. Other stores are not affected. |
| The Blink plugin breaks BTCPay | **Plugins** > **Installed Plugins** > Blink > **Uninstall** > **Restart now**. First check no other store uses Blink. |
| An NWC secret may have leaked | Delete the connection in Alby Hub at once, then remove it from BTCPay. |
| `pay.myprepstock.com` breaks certificates or the main domain | Remove `pay.myprepstock.com` from `BTCPAY_ADDITIONAL_HOSTS` (keep the other hosts) and rerun the setup script; or remove it from the Domains field in Coolify and redeploy. Then delete the `pay` DNS record. Check `curl -I <your BTCPay URL>`. |
| The whole store must stop taking payments | Turn off both payment methods in the MyPrepstock store. Existing invoices and records stay. If you want the store gone: **Settings** > **General** > **Delete this store** (cannot be undone; keep its invoices exported first if you need them for tax). |
| A BTCPay update went wrong | Restore the backup you made in section 1.5, following the same official guide (docker) or Coolify's restore steps. |

Invoices cannot be deleted in BTCPay, only archived. That is fine for accounting.

## Sources

Accessed 27 Nov 2026 unless stated.

**Read directly (source files cloned from public GitHub):**
- Blink plugin source, Kukks/BTCPayServerPlugins, `master` at commit `a7becc2` (18 Nov 2026):
  `Plugins/BTCPayServer.Plugins.Blink/` (`README.md`, `BlinkPlugin.cs`, `.csproj`: version 1.1.4,
  requires BTCPay `>=2.4.7`).
  <https://github.com/Kukks/BTCPayServerPlugins/tree/master/Plugins/BTCPayServer.Plugins.Blink>
- Commit "Blink: support non-custodial (Spark) accounts for receiving", 15 Jul 2026 (version 1.1.0):
  <https://github.com/Kukks/BTCPayServerPlugins/commit/9fa3a9b6ed4bbf5d029b8288988127517e6c3e70>
- Commit "Require BTCPay 2.4.7 for the plugins built against it", 29 Oct 2026 (Blink 1.1.3 to
  1.1.4, `>=2.4.2` to `>=2.4.7`; Nostr 1.1.23):
  <https://github.com/Kukks/BTCPayServerPlugins/commit/1854216a0456032ed8e84cdc79ece40fa65b55c2>
- Breez / Greenlight plugin source (`BreezSettings.cs`, `Mnemonic` field) and Nostr plugin source
  (NWC connection format) in the same repository.
- BTCPay Server release tags (latest `v2.4.7`): <https://github.com/btcpayserver/btcpayserver/releases>
- BTCPay documentation source, btcpayserver/btcpayserver-doc at commit `ca5cffc` (23 Nov 2026),
  published at docs.btcpayserver.org:
  - Plugins (install, remove, restart): <https://docs.btcpayserver.org/Plugins/>
  - Server settings FAQ (version in footer, update via Maintenance or SSH):
    <https://docs.btcpayserver.org/FAQ/ServerSettings/>
  - Apps FAQ (`BTCPAY_ADDITIONAL_HOSTS`, certificate warning): <https://docs.btcpayserver.org/FAQ/Apps/>
  - Stores FAQ (invoice expiry, confirmations, RBF, payment tolerance, archiving):
    <https://docs.btcpayserver.org/FAQ/Stores/>
  - Wallet FAQ (xpub only): <https://docs.btcpayserver.org/FAQ/Wallet/>
  - Lightning setup (Use custom node, Test connection):
    <https://docs.btcpayserver.org/LightningNetwork-Setup/>
  - Refunds: <https://docs.btcpayserver.org/Refund/>
  - Webhooks (General FAQ): <https://docs.btcpayserver.org/FAQ/General/>
  - E-commerce integration guide (discount per payment method at invoice creation):
    <https://docs.btcpayserver.org/Development/ecommerce-integration-guide/>
  - Docker updating and backup: <https://docs.btcpayserver.org/Docker/updating/>,
    <https://docs.btcpayserver.org/Docker/backup-restore/>
  - Signing a PSBT with Sparrow: <https://docs.btcpayserver.org/Sign-PSBT-with-sparrow-wallet/>

**Seen only in search results** (these hosts were not reachable from the session that wrote this, so
the pages were not opened; check them yourself):
- BTCPay public plugin directory, Blink page:
  <https://plugin-builder.btcpayserver.org/public/plugins/blink> (unreachable).
- Blink developer docs, BTCPay plugin (Spark needs plugin 1.1.0+):
  <https://dev.blink.sv/examples/btcpayserver-plugin> (unreachable).
- Blink blog, "Blink's BTCPay Server plugin with non-custodial accounts" (plugin 1.1.0+, BTCPay
  2.4.2+): <https://blink.sv/blog/blinks-btcpay-server-plugin-with-non-custodial-accounts>
  (unreachable).
- Blink FAQ, non-custodial (Spark), backup and switching:
  <https://faq.blink.sv/non-custodial-spark>,
  <https://faq.blink.sv/non-custodial-spark/how-do-i-back-up-my-non-custodial-wallet>.
- Blink, "Case study: Spark unilateral exit on Bitcoin mainnet":
  <https://blink.sv/blog/case-study-spark-unilateral-exit-on-bitcoin-mainnet>
- Spark trust model (the protocol's own site):
  <https://www.spark.money/research/spark-statechain-operator-trust-assumptions>
- WalletScrutiny, Spark-based wallets custody review:
  <https://gitlab.com/walletscrutiny/walletScrutinyCom/-/work_items/947>
- Alby guide, BTCPay Server with Alby Hub:
  <https://guides.getalby.com/user-guide/alby-hub/app-connections/btcpay-server>
- Coolify domains (comma-separated domains, automatic certificates):
  <https://coolify.io/docs/knowledge-base/domains>
- BTCPay hot-wallet thefts, November 2026 (press coverage of the project's advisory):
  <https://www.bleepingcomputer.com/news/security/btcpay-server-warns-of-hot-wallet-thefts-targeting-outdated-instances/>,
  <https://decrypt.co/382324/btcpay-tells-merchants-switch-off-servers-amid-hot-wallet-attack-reports>.
  The project's own post on blog.btcpayserver.org was not found by search; read it there.
- BTCPay discussion on promo codes (flat discounts only):
  <https://github.com/btcpayserver/btcpayserver/discussions/5425>
