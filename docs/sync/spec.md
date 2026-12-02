# Sync spec and threat model (task S1 of ADR-0010)

**Status:** accepted, 1 Dec 2026: the owner approved every recommendation in section 13. Binding for tasks S2 to S12. **Sync is a 1.x feature: nothing in this file is part of v1.**

**Basis.** [ADR-0010](../adr/0010-sync.md) (option B, accepted 27 Nov 2026, section 11.1) and [ADR-0011](../adr/0011-monetization.md) (sync is paid; the relay checks entitlement per household; "use your own relay" is free; the relay runs on the owner's server). Recovery is by code only: no email, nothing held by the project.

**How to cite.** Every rule has a stable id (`SYNC-n`). Ids are names, not an order: gaps are deliberate and a rule is never renumbered. Threats are `T-n`, user-facing states `ST-n`. A brief cites the ids listed for it in section 12.

**How facts are marked.** Outside claims carry a source like [S3] (section 14, all read on 27 Nov 2026). Claims that could not be checked from this session are marked *(not verified)* and assigned to the task that must check them.

**Words.** *Household*: the group of devices that share one inventory. *Mailbox*: the household's storage on a relay, identified by a random public key. *Authored* data is what a person did on a device; *derived* data is recalculated from it and is never sent. *Stamp*: the pair that orders two versions of a row (SYNC-91).

---

## 1. Scope

**SYNC-1. Phase 1 (this spec): one person's own devices.** iPhone, Android and the web app share one household: linking by QR code, a recovery code, automatic end-to-end encrypted sync through one relay, a device list, "Reset sync", "Stop syncing on this device", "Stop syncing and delete synced data". The mailbox doubles as the off-device backup.

**SYNC-2. Identities.** All are random and say nothing about a person.

| Id | What | Made | Lifetime |
|---|---|---|---|
| `householdId` | UUIDv7, the *lineage* of a household | by the first device when sync is switched on | kept across "Reset sync"; a new one only after "Stop syncing and delete synced data" |
| `epoch` | integer, starts at 1 | +1 at every new household secret (SYNC-34) | — |
| `deviceId` | the existing `meta.deviceId` (architecture §7.1) | first run | the installation |
| mailbox public key | derived from the household secret (SYNC-22) | — | one epoch |

**SYNC-3. Hooks that phase 2 (family) needs, built in phase 1.**

1. `updatedBy` on every synced row (SYNC-91): History can later say which device, and so which person, did something.
2. The `devices` store carries each device's public device key (SYNC-160), so a new household secret can be sent to the remaining devices (SYNC-167).
3. Envelope type `0x05` (rotation) and the address label `rot/<deviceId>` are reserved (SYNC-60, SYNC-66).
4. The device row has a nullable `memberId` (SYNC-160); phase 1 always writes `null`.
5. The entitlement status returns the plan (`personal` or `family`), which phase 2 uses to offer invites (SYNC-142).
6. The merge rules of section 6 do not assume one person: they hold for any number of concurrent devices.

**SYNC-4. Out of scope.** Background sync (ADR-0010 §5.8). Push of any kind. Syncing device-local stores (SYNC-113). Roles or permissions inside a household. Forward secrecy. Hiding from the relay that a mailbox exists, its size class and when it is written (section 9.3). Several households on one device. Several relays at once (the relay list has one entry in phase 1; the format allows more). Selling or checkout screens (ADR-0011 tasks 3 to 7); this spec fixes only what the relay and the sync client need from them (section 7.2).

**SYNC-5. Principles.**

1. **Offline first.** Every v1 flow works unchanged with sync on and the network off. Sync never blocks a read, a write or a screen (SYNC-180).
2. **Local data is never touched by the state of sync.** A plan that ends, a relay that disappears, a device that is removed, a failed decryption: none of them deletes or hides local data. The only sync actions that change local data are applying a merge and the user's own choice "Use the household's data" when joining (SYNC-114).
3. **Opt-in, no account.** Nothing is generated, stored or sent until the user switches sync on.
4. **The relay is a mailbox, not the only copy.** Every device holds everything and re-uploads what the relay lost (SYNC-84).
5. **One merge function.** The same pure function merges a segment, a checkpoint and a join. It lives in `domain/sync/`, has no I/O, and is the subject of the property tests (SYNC-116).

**SYNC-6. Protocol version.** This is protocol version 1 (`v: 1` in every body, byte `0x01` in every envelope, `v1` in every derivation label). A device ignores what it cannot parse and never deletes it. A later version may add envelope types, body fields and rules; it must keep version 1 devices working or stop them cleanly through SYNC-118.

---

## 2. Keys

### 2.1 Primitives

**SYNC-20. Allowed primitives (ADR-0010 decision 12).**

| Purpose | Primitive | Where it runs |
|---|---|---|
| Key derivation | HKDF-SHA-256 (RFC 5869), `deriveBits` | WebCrypto |
| Addresses | HMAC-SHA-256, truncated | WebCrypto |
| Hashes, event ids | SHA-256 | WebCrypto |
| Encryption of everything | AES-256-GCM, 96-bit nonce, 128-bit tag | WebCrypto |
| Key agreement (pairing, rotation) | ECDH on P-256, `deriveBits` to 256 bits | WebCrypto |
| Randomness | `crypto.getRandomValues` | platform |
| Event signatures (required by Nostr) | BIP-340 Schnorr on secp256k1: sign, verify, public key from secret key | bundled `@noble/curves` 2.4.0 (MIT) [S10] |

Nothing else. No cipher, no key agreement and no key derivation in bundled JavaScript: bundled code only signs. The BIP-39 word list (SYNC-40) is an encoding, not cryptography. An optional DEFLATE fallback (SYNC-62) is compression, not cryptography.

**Why P-256 and not X25519 for key agreement.** WebCrypto X25519 arrived in Chromium, including Android WebView, with version 133 (February 2025) [S7]; for Safari and WKWebView the sources disagree (Safari 17.0 according to the MDN-derived data, default-on only from WebKit builds of December 2024 according to the implementers' timeline) [S7][S8]. The iOS app targets iOS 15.0 (`app/ios`, `IPHONEOS_DEPLOYMENT_TARGET`) and the Android app API 24 with whatever WebView the phone has, which on some de-Googled systems lags. ECDH on P-256, HKDF, HMAC and AES-GCM have been in every WebCrypto implementation for years. Choosing P-256 means one code path, no feature detection and no bundled fallback (which decision 12 would forbid). Ed25519 is not needed at all: the only signatures are the Schnorr signatures Nostr requires.

**SYNC-20a. Secure context.** `crypto.subtle` exists only in secure contexts. The PWA (`https://`) and Android (`https://localhost`) are; `capacitor://localhost` on iOS is expected to be *(not verified on a device from this session; S4 checks it first, on iOS 15)*. If `crypto.subtle` is missing, sync cannot be switched on and Settings says so (ST-14); nothing falls back to JavaScript crypto.

### 2.2 Derivations

**SYNC-21. Household secret.** `HS` = 32 bytes from `crypto.getRandomValues`, made by the device that switches sync on, and again at every rotation (SYNC-34). `SALT` = the 19 ASCII bytes `myprepstock-sync-v1`. Every key below is `HKDF-SHA-256(ikm = HS, salt = SALT, info = ASCII label, L = 32 bytes)` unless stated.

**SYNC-22. Mailbox key.** `info = "mps/sync/v1/mailbox-key/" + counter` with `counter = 0` in decimal. The 32 output bytes, read as a big-endian integer, are the secp256k1 secret key. If the value is 0 or not below the curve order, repeat with `counter + 1` (probability about 2^-128; the rule exists so the derivation is total). The x-only public key (BIP-340, 32 bytes, lower-case hex) is the Nostr `pubkey` of every event of the household and is the only name the relay has for it.

**SYNC-23. Content key.** `info = "mps/sync/v1/content-key"`: the AES-256-GCM key of every head, segment, checkpoint chunk and marker (SYNC-60). On the web it is imported non-extractable.

**SYNC-24. Address key.** `info = "mps/sync/v1/address-key"`: the HMAC-SHA-256 key that turns a label into an opaque `d` tag (SYNC-66).

**SYNC-25. Fingerprint.** `info = "mps/sync/v1/fingerprint"`, `L = 4`: shown as 8 upper-case hex digits in two groups (`A5BE-D706`). It is printed next to the recovery code and shown in Settings, so a person can tell whether a paper code is the current one. It is not a secret and is never sent to the relay.

**SYNC-26. Device key.** Each device makes one ECDH P-256 key pair when it starts pairing (SYNC-50) or, for the first device and for a device restored with the recovery code, when sync is switched on. The public key (65 bytes, uncompressed, `0x04 || X || Y`) is stored in the device's row (SYNC-160). The private key never leaves the device. It is used to receive the household secret at pairing and, in phase 2, at rotation.

**Not derived:** the pairing keys (SYNC-52) come from the pairing token and the ECDH result, not from `HS`.

### 2.3 Storage, rotation, removal

**SYNC-27. Where each secret lives.**

| Secret | iOS | Android | Web app |
|---|---|---|---|
| `HS` (and `epoch`, `householdId`, relay list) | Keychain through `@aparajita/capacitor-secure-storage` (ADR-0008), item set to this device only, not synchronised to iCloud Keychain | the same plugin: a value encrypted by an Android Keystore key | a record in IndexedDB database `myprepstock-keys`: `HS` wrapped with AES-256-GCM under a **non-extractable** `CryptoKey` stored beside it |
| Device private key | exported once as JWK into the same secure storage; imported non-extractable at each start | the same | a non-extractable `CryptoKey` in `myprepstock-keys` (never exported) |
| Mailbox secret key, content key, address key | derived in memory at start; never stored | the same | the same |
| Activation code, if one was typed on this device (SYNC-153) | secure storage | secure storage | wrapped like `HS` |
| Recovery code | it is `HS`; shown on request (SYNC-44); never stored in another form | — | — |

Rules:

1. **Native: no secret in IndexedDB** (ADR-0010 D9), in `localStorage`, in the snapshot file or in an export. `meta.syncState` (SYNC-170) holds only non-secret state.
2. The secure-storage settings (this-device-only accessibility on iOS, exclusion from Android backup and device transfer) are set and tested in S4 *(the plugin's defaults were not verified from this session)*. A Keystore key does not move to a new phone: after a device transfer the stored value cannot be decrypted, which SYNC-33 handles.
3. **Web: what the wrapping does and does not do.** It keeps the raw secret out of plain storage and makes the wrapping key impossible to export through the API. It does **not** protect against code running in the origin (it can ask the browser to unwrap) or against someone who copies the whole browser profile. This is stated in the threat model (T-9) and must not be described to users as equivalent to a phone's secure storage.
4. In memory, raw key bytes are kept in one module (`services/sync/crypto`), never logged, never put in React state, an error message or a URL.

**SYNC-33. A device that cannot read its secret** (Keystore key gone after a transfer, browser storage wiped, secure storage error) keeps all its local data, switches to "Link this device again" (ST-9) and pairs or restores like a new device. Because its `householdId` is unknown, it joins through SYNC-114.

**SYNC-34. Rotation.** A new `HS` is made by "Reset sync" (SYNC-163), which also raises `epoch` by 1. Everything derived changes with it: mailbox key, content key, address key, fingerprint, recovery code. There is no partial rotation. Device keys are not rotated by a reset; a device makes a new device key each time it pairs.

**SYNC-35. Removal of secrets.** "Stop syncing on this device" and "Delete all data" delete every item of SYNC-27 from secure storage or `myprepstock-keys`, then `meta.syncState`, and only then report success (the same "check each step" rule as architecture §10.4 rule 7).

**SYNC-36. Nonce and key-use limits.** One content key encrypts at most 2^32 envelopes with random 96-bit nonces (the NIST bound for random nonces). A household that rewrites its open segment every minute, all day, on five devices needs over 1,600 years to reach it. No counter is kept; the bound is recorded here so that a future high-volume use (for example photos) revisits it.

### 2.4 Test vectors

**SYNC-190.** The script [`vectors/vectors.mjs`](vectors/vectors.mjs) recomputes every value below with Node's WebCrypto (and `@noble/curves` for the signatures) and writes [`vectors/vectors.json`](vectors/vectors.json), which holds the full inputs and outputs, including the long ones not printed here. `npm run check` in `docs/sync/vectors/` fails if the file and the script disagree. S4 copies `vectors.json` into its unit tests and must pass them on Node, Chromium and WebKit.

**SYNC-191.** All inputs of the vectors are fixed, including nonces and the BIP-340 auxiliary randomness (32 zero bytes). **No fixed value may appear in product code**; a test asserts that two encryptions of the same input differ.

**SYNC-192.** Negative vectors (in the script): an envelope with one altered byte, an envelope opened with a key that differs in one bit, and an envelope presented at another address must all fail to open.

**Derivations** (`HS = 000102…1f`, the 32 bytes 0x00 to 0x1f):

| Value | Label | Output (hex) |
|---|---|---|
| Mailbox secret key | `mps/sync/v1/mailbox-key/0` | `7dc614ac84ad60e4fe3d7dc181809765069a032d6b284a580803e9ea37451112` |
| Mailbox public key (x-only) | — | `4c587fc1a7be9bc2a19af322433c614f10ba51305904c082cfd939ffb7d7483f` |
| Content key | `mps/sync/v1/content-key` | `60edb9375de7a0d34f89492764176d56f063f6d376d88512d1d05a97ba52e3b0` |
| Address key | `mps/sync/v1/address-key` | `abe9cb8edb7f24db5f118452a5ad01dcb5f72e71668ff5b2d0826851e8159bb2` |
| Fingerprint | `mps/sync/v1/fingerprint` | `a5bed706`, shown `A5BE-D706` |

**Recovery code** for the same `HS` (SYNC-40, SYNC-41): BIP-39 checksum byte `63`; words

```
abandon amount liar amount expire adjust cage candy
arch gather drum bullet absurd math era live
bid rhythm alien crouch range attend journey unaware
```

QR text: `MPSR1:AEAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6UE2C5MQ` (check bytes `509a1759`).

**Addresses** (SYNC-66), device A = `0193a5e0-7c1e-7000-8000-00000000000a`:

| Label | `d` |
|---|---|
| `head/<A>` | `ce4542c601589f9b3cf7c219bed2377e` |
| `seg/<A>/1` | `43a41eb9fbd26034ff60dab9bb265c05` |
| `ckpt/<A>/1/0` | `f4786958dd6b64eb8bb9f39f491402a9` |
| `retired` | `515c8e5c23900c7ce712b20f2e121b5a` |

**Encryption** (SYNC-60 to SYNC-65): a segment with one `use` event (the JSON is in `vectors.json`), uncompressed, nonce `a0a1a2a3a4a5a6a7a8a9aaab`, address `seg/<A>/1`:

| | |
|---|---|
| AAD (hex) | `6d70732f73796e632f76312f616164` `00` `01` `02` then the 32 ASCII bytes of the `d` value |
| Body, padded, envelope | 762, 1,024 and 1,054 bytes |
| Envelope starts | `0102a0a1a2a3a4a5a6a7a8a9aaab395dc2350e0143fcac419b54c1e4b33173…` |
| Tag (last 16 bytes) | `b1caaa98f709788b13d159359c03eee2` |
| SHA-256 of the envelope | `cd9b6034da0a3b2bb4e5479d955269adce35959b7aaaf4818e82cd7666960d67` |

A second envelope uses codec 1 (DEFLATE): a decoder must open it; an encoder need not reproduce its bytes.

**Signatures** (SYNC-67, SYNC-120), mailbox key above, `created_at = 1795773600`, auxiliary randomness zero:

| Event | `id` | `sig` |
|---|---|---|
| Kind 30078 carrying the segment above, tags `[["d","43a41eb9…5c05"]]` | `aa1dd779da5e30fe9d0bc0d14499d3269f621a6489da6aa4d298fc713d1bea1a` | `c00d7adc8bcf0e1f1caf093d6428683d3db11188ca20fb7a82d82f4b75821b9b6059a14adc4ef47404856f805fd22acec5a8422f437bded61ce21efbda1ca116` |
| Kind 30078, `[["d","example-empty-address"]]`, empty content | `1ee45dcd34bbf491a8133f1ec9d122af656eb2d907018668251a71d2bd50153e` | `c69efeba11afc4807ff5afa58936d4a535d52254d2ae3d65a56a60be96ea907792ffc04514b89b9eb308107193606308a76b3c6396c71bc43ff41667bf9d9204` |
| Kind 22242 (NIP-42), `[["relay","wss://relay.example.org"],["challenge","c0ffee00c0ffee00c0ffee00c0ffee00"]]` | `bd4ac559e150a84734b4b3b4863ec00eee2c8600896ae8d1ea7abd3148698c45` | `8d93587343463562c28797bc0e49b4013e56128e5f6f97385b1c24212721d744b0946de8193aaee1a62b8127233c48f81ef3797041f291eb0e9e8cb5ba484c87` |

The serialised form that is hashed is `[0,"<pubkey>",<created_at>,<kind>,<tags>,"<content>"]` with no spaces (NIP-01); both short events are printed whole in `vectors.json`.

**Pairing** (SYNC-50 to SYNC-58): token `f0f1…ff` (16 bytes), new device private scalar `11…11`, linked device's one-time scalar `22…22`:

| Value | Output |
|---|---|
| ECDH shared secret | `ccfc261f58193c98ca4ad4a53bbac6f0ee29bc4d48438090446908622ca79af6` |
| Pairing key | `a29a9afb389175c381d51aba2d2f3a3e19439dfb879e5d2cfbd03fae3909d25e` |
| Comparison code | bytes `7baa4dff`, shown `758 655` |
| Pairing address `d` | `a36a69d4e01038aa8158cea9609830cb` |
| Pairing Nostr public key | `d5151e009369bb7d44bf256c4ca08851930520ca4e0a61a31349f7f707db7d50` |
| QR text | 234 characters, starts `MPSP1:AHYPD4XT6T27N57Y…` |

**Entitlement hashes** (SYNC-143, SYNC-144): code `MPS-ABCDE-FGHJK-MNPQR-STVWX-YZ234` gives `cae6ad5be114ad98e1549a935703a3180fb64791b264418ebfaffd5c47b202c2`; Apple original transaction `2000000123456789` gives `8e29794a9da53ae2458dfe14e40d12b68ecfc7552610505bf6a77b20366ba0a5`.

---

## 3. Recovery code

**SYNC-40. Format: 24 words and a QR code, both, of the same secret** (owner point 2).

- **Words:** the 32 bytes of `HS` as a BIP-39 mnemonic: `HS` followed by the first byte of `SHA-256(HS)` gives 264 bits, cut into 24 groups of 11 bits, each an index into the 2,048-word **English** list. The words *are* the secret (the "entropy"): there is no passphrase and no PBKDF2 "seed" step. The checksum byte catches 255 of 256 random mistakes; a word that is not on the list is caught at once; every word is identified by its first four letters, so the entry field completes words.
- **QR:** the text `MPSR1:` followed by RFC 4648 base32 (upper case, no padding) of `0x01 || HS || check`, where `check` = the first 4 bytes of `SHA-256("mps/sync/v1/recovery-check" || 0x01 || HS)`. Upper-case base32 keeps the QR in alphanumeric mode (66 characters, a small code that prints and scans well).
- **Why both.** A printed QR restores a phone in one scan and has no language. Words survive a damaged print, can be written by hand, read over the phone, typed where there is no camera, and are what a password manager stores well. 24 words rather than fewer because the code must carry all 256 bits: nothing is held by a server that could stretch a shorter code.
- **Why the English list in every language.** BIP-39 has no official list for German, Polish or Russian, and mixed lists would make a code depend on the app language. The words are a code alphabet, not interface text; the labels around them are translated. The word list ships in the lazy sync chunk (about 6 KB gzipped, to be measured in S4).

**SYNC-41. The code restores exactly one epoch.** After "Reset sync" the old code opens nothing; the restore screen then says so (ST-11), helped by the `retired` marker (SYNC-163). The sheet and the Settings row show the fingerprint (SYNC-25) and the date the code was made.

**SYNC-42. Restore** ("Restore with recovery code", also the camera-less way to link a device, SYNC-57): scan the QR or type the words; the app checks the checksum, derives the keys, connects, and reads the mailbox. A household on its own relay also needs the relay address: the QR sheet prints it, and the screen has an "I use my own relay" field. The restored device then joins through SYNC-114.

**SYNC-43. When the code is shown.**

1. When sync is first switched on, before any data is uploaded: the warning (SYNC-46), then the code, then SYNC-45.
2. After "Reset sync": the same, for the new code.
3. On request: Settings › Sync › Recovery code, behind the device's own unlock where the platform offers it (the plugin's biometric or passcode prompt on native *(S4 decides whether the plugin supports it)*; a "show" tap on the web).

The code is never sent anywhere by the app, never put in a notification, a log, the share cache or an analytics event (there are none).

**SYNC-44. Saving it: three offers, none of which the app can verify.**

| Offer | iOS app | Android app | Web app |
|---|---|---|---|
| **Save to password manager** | A small native call saves a credential for the project's domain: account `MyPrepstock recovery code A5BE-D706`, password = the 24 words. This needs the Associated Domains capability (`webcredentials:`) and an association file served by the website. *(Planned API: `SecAddSharedWebCredential`; not verified from this session, S4/S8 test it on a device.)* | Android 14 and later: the platform Credential Manager with a "create password" request, which goes to whatever password manager the user chose. *(Whether the Jetpack library does this without Play Services on a de-Googled phone was not verifiable; S8 tests on one. No Play Services module may be added.)* Below Android 14, or if that fails: the HTML form below. | A real form with `autocomplete="username"` and `autocomplete="new-password"` fields, submitted in the way the browser's own password manager recognises; in Chromium also `navigator.credentials.store`. |
| **Print** | the printable sheet (SYNC-47) | the same | the same |
| **Copy** | to the clipboard, flagged sensitive where the platform allows, with the text "Paste it into your password manager now." | the same | the same |

Honest limits, which S7 must design around:

- **In a WebView the HTML route is unreliable.** Developers report that WKWebView fills saved passwords but does not offer to *save* new ones, even with an associated domain [S9]. So iOS uses the native call, never the HTML form. On Android the WebView does pass `autocomplete` hints to the Autofill framework, but whether a save prompt appears depends on the user's password manager.
- **The app never learns whether anything was saved.** The user can dismiss the system sheet. So no offer counts as proof, and SYNC-45 always applies.
- The web app's Content Security Policy has `form-action 'none'`; the form is handled in script and never navigates, which the policy allows.
- A code stored in iCloud Keychain or another cloud password manager is as safe as that account. The screen says "Save it where you keep your other important passwords" and does not recommend a product.

**SYNC-45. Confirm before sync starts.** After the code is shown, the user types two of the 24 words (positions chosen at random) or scans the printed QR. Only then is the first checkpoint uploaded. Reason: the one unrecoverable failure of this design is a household whose only copy of the code was never written down; two words cost ten seconds. (Owner point 2 includes this step.)

**SYNC-46. The warning, exact English text** (owner point 1; `pt-PT` is added with it in S8, then the other eight languages):

> **Keep your recovery code safe**
>
> Your synced data is locked with a key that only your devices have. We do not have it and we cannot reset it.
>
> If you lose every linked device and this code, your synced data cannot be recovered by anyone, including us.
>
> Anyone who has this code can read and change your inventory. Keep it private.

Checkbox, required to continue: **"I understand that MyPrepstock cannot recover my data without this code."**

Short form, for the Settings row and the kit review: **"Without this code or a linked device, your synced data cannot be recovered by anyone."**

The text must not soften this ("may be hard to recover"), must not promise support can help, and must not appear only behind a link.

**SYNC-47. In the printable checklist.** The print dialog (architecture §10.6) gains a switch "Include the sync recovery code", **off by default**, shown only while sync is on. When on, the sheet ends with its own page: the title "MyPrepstock sync recovery code", the fingerprint and date, the QR (with the relay address if it is not the default), the 24 words numbered in four columns, and the short warning of SYNC-46 plus "Keep this page with your important documents. Do not photograph or share it." The page is produced on the device like the rest of the sheet; because the file then contains the code, the share step shows "This file contains your recovery code." The HTML print path (Japanese, Chinese) gets the same page.

**SYNC-48. Kit-review reminder.** While sync is on, a review that starts gets one more fixed check, id `recoveryCode`, after `essentials`: "You still know where your recovery code is", with a "Show code" action. It is frozen into `checkIds` like the others, so reviews in progress are unaffected. It is a household check: ticking it on one device ticks it for all.

**SYNC-49. A lost code is not an emergency while one device is linked:** the code can be shown again (SYNC-43). A code someone else has seen is: Settings offers "Reset sync" (SYNC-163) next to the code, with that sentence.

---

## 4. Pairing

Roles: **N** is the new device, **O** a device already linked.

**SYNC-50. N prepares.** N makes: a fresh device key pair (SYNC-26); a 16-byte random **token**; from the token a one-time Nostr key, `HKDF(ikm = token, salt = SALT, info = "mps/sync/v1/pairing-nostr-key/" + counter)` with the counter rule of SYNC-22; and the pairing address `d` = lower-case hex of the first 16 bytes of `SHA-256("mps/sync/v1/pairing-address" || token)`. N connects to the relay named in its QR, authenticates with the one-time Nostr key (SYNC-120) and subscribes to `{"kinds":[30078],"#p":[<one-time public key>]}`.

**SYNC-51. The QR.** Text `MPSP1:` + base32 (as SYNC-40) of:

```
0x01 | token (16) | created (uint32 BE, Unix seconds) | N's device public key (65)
     | N's deviceId (16, the UUID bytes) | nameLen (1) | name (UTF-8, at most 40 bytes)
     | relayLen (1) | relay URL (UTF-8, at most 120 bytes)
```

The name is N's suggested device name ("MacBook, Chrome"), which the user can edit later. The relay is the project relay unless the user opened "My household uses its own relay" on N and typed one. The QR contains no household secret. It does contain the token, which is why SYNC-54 exists.

**SYNC-52. O answers.** O scans (the scanner's QR mode, ADR-0010 §5.3), checks the version byte and `created` (refused if more than 10 minutes old or more than 2 minutes ahead of O's clock, ST-13), makes a **one-time** ECDH P-256 key pair, and computes:

```
Z        = ECDH(O's one-time private key, N's device public key)          // 32 bytes
T        = 0x00 || N's device public key (65) || O's one-time public key (65)
pairKey  = HKDF(ikm = Z, salt = token, info = "mps/sync/v1/pairing-key" || T, L = 32)
code     = uint32BE(HKDF(ikm = Z, salt = token, info = "mps/sync/v1/pairing-sas" || T, L = 4)) mod 1,000,000
```

`code` is shown as six digits in two groups, with leading zeros.

**SYNC-53. Confirmation on O.** O shows "Add 'MacBook, Chrome' to your household?" and the six digits, with "Check that the other device shows the same number." Nothing is sent before the user taps **Add device**. Then O publishes one event, signed with the mailbox key, to the relay named in the QR:

- kind 30078, tags `["d", <pairing address>]`, `["p", <one-time public key>]`, `["expiration", <now + 600>]`;
- content: an envelope of type `0x04`: `0x01 | 0x04 | nonce (12) | O's one-time public key (65) | AES-256-GCM(pairKey, padded body)`, with the AAD of SYNC-61 and the padding of SYNC-63;
- body (JSON): `{"v":1,"hs":"<HS, base64>","epoch":n,"household":"<householdId>","relays":["wss://…"],"from":"<O's deviceId>","device":"<N's deviceId>"}`.

**SYNC-54. Confirmation on N.** N receives the event, computes `Z` with its device private key, derives `pairKey` and `code`, and shows the six digits with "Does your other device show 758 655?" and the buttons **Yes, link this device** and **No**. Only on Yes does N decrypt, check `device` equals its own id, store the secret (SYNC-27) and continue with SYNC-58. On No, or if **a second, different answer** arrives for the same token, N discards everything and says "Linking was stopped. Start again." (ST-13).

Why two confirmations: the QR gives O an authentic copy of N's key, but nothing tells N that the answer came from O. Someone who saw the QR (a photo of the screen, the pasted link of SYNC-57) could answer first with *their own* household secret, and N would then upload its inventory into a stranger's mailbox. The relay cannot do this (it does not know the token, which salts the keys), but a QR observer can, so the person compares the numbers. A wrong answer matches with probability one in a million and N accepts only one answer.

**SYNC-55. Timeouts.** The QR is valid for 5 minutes on N (a visible countdown, then "Show a new code", which makes a new token and key pair). The pairing event expires on the relay after 10 minutes (NIP-40 `expiration`) and O overwrites the address with empty content when N's device row appears or at its next sync. N keeps the one-time Nostr key only for the attempt.

**SYNC-56. Replay protection.** The token is used once. `pairKey` depends on the token and on both public keys, so an answer recorded from one attempt opens nothing in another. The AAD binds the ciphertext to the pairing address. N's device key pair is new per attempt. An old pairing event replayed by the relay after N has linked is ignored: N is no longer listening for that token.

**SYNC-57. Without a camera.**

1. **Paste the link.** N shows the QR text with "Copy". On O: "Enter the code from the new device" takes the pasted text. The rest is identical, including both confirmations, which matter more here because the text may travel through a chat.
2. **Recovery code.** N chooses "Restore with recovery code" (SYNC-42). No linked device is needed, and none is asked: holding the code is holding the household.

**SYNC-58. After the secret arrives.** N derives its keys, authenticates as the mailbox, reads the heads and the newest checkpoint, joins (SYNC-114 if its `householdId` is new to it, a plain merge if it is re-linking after a reset), writes its own row in `devices`, publishes its head, and shows the device list. O shows "MacBook, Chrome was added" when the row arrives.

**SYNC-59. The web app as a device** (ADR-0011 D5).

1. It pairs and restores like any device, and can be the first device of a household (a code bought on the website, SYNC-144). A web app that is not linked stays local-only and never contacts the relay.
2. Its camera can scan a QR (the bundled scanner); on a computer without one, SYNC-57.
3. Each browser profile is its own device. At linking the app calls `navigator.storage.persist()` and says plainly that a browser may clear website storage; when that happens the web app shows ST-9 and gets everything back by linking again.
4. Only one tab runs the sync engine (Web Locks API where present, otherwise a `BroadcastChannel` election); other tabs see the data through the database as today.
5. Its secrets are stored as SYNC-27 says, with the limits stated there.

---

## 5. Envelopes and journal

### 5.1 Envelope

**SYNC-60. Layout.** The `content` of an event is the base64 (RFC 4648, with padding) of:

```
0x01 version | type (1) | nonce (12) | [type 0x04 only: sender's one-time public key (65)] | ciphertext || tag (16)
```

| Type | Meaning | Key |
|---|---|---|
| `0x01` | head (SYNC-68) | content key |
| `0x02` | segment (SYNC-70) | content key |
| `0x03` | checkpoint chunk (SYNC-76) | content key |
| `0x04` | pairing answer (SYNC-53) | pairing key |
| `0x05` | rotation message (phase 2, SYNC-167) | reserved |
| `0x06` | retired marker (SYNC-163) | content key |

An event with **empty content** is an emptied address (SYNC-80): readers treat it as absent.

**SYNC-61. Associated data.** `AAD = "mps/sync/v1/aad" || 0x00 || version || type || the ASCII bytes of the event's d tag`. A ciphertext therefore opens only at its own address and as its own type: the relay cannot present a segment as a head or move a blob to another address.

**SYNC-62. Body.** `body = codec (1) || data`. Codec `0x00`: `data` is UTF-8 JSON. Codec `0x01`: `data` is raw DEFLATE (RFC 1951) of the JSON. Every device must read both. A device writes codec 1 when the platform has `CompressionStream('deflate-raw')` or S4 bundles a small inflate/deflate fallback, else codec 0 *(S4 measures and decides; compression is not encryption and decision 12 does not restrict it)*. JSON is written without insignificant whitespace; readers ignore unknown properties.

**SYNC-63. Padding.** `padded = uint32BE(len(body)) || body || zero bytes` up to the smallest bucket of **1,024, 2,048, 4,096, 8,192, 16,384 or 32,768** bytes that holds `len(body) + 4`. A reader rejects a padded length that is not a bucket, a length prefix that does not fit and any non-zero padding byte. The largest body is 32,764 bytes; the largest envelope 32,798 bytes; its base64 43,732 characters, which with the event's own fields stays under strfry's default event limit of 65,536 bytes [S5]. On a relay that advertises a smaller limit the device uses a smaller largest bucket (SYNC-123).

**SYNC-64. Nonce and failure.** The nonce is 12 fresh random bytes for every encryption; never a counter, never reused, never derived from content. An envelope that fails authentication is discarded, counted and reported as SYNC-185; it is never partly used.

**SYNC-65. What is inside and outside.** Inside the ciphertext: every row, every id, the device id and name, sequence numbers, the epoch, the household id. Outside (visible to the relay): the mailbox public key, the opaque `d`, the head marker tag (SYNC-69), `created_at`, the padded size, the signature.

**SYNC-66. Addresses.** `d` = lower-case hex of the first 16 bytes of `HMAC-SHA-256(address key, label)`, with these labels (ASCII; ids in their canonical text form):

| Label | Holds |
|---|---|
| `head/<deviceId>` | that device's head |
| `seg/<deviceId>/<n>` | its segment number `n` (1, 2, …) |
| `ckpt/<deviceId>/<c>/<i>` | chunk `i` (from 0) of its checkpoint number `c` |
| `rot/<deviceId>` | phase 2: the new secret for that device |
| `retired` | the retired marker |

**One writer per address:** a device writes only labels that carry its own id, with two exceptions that every device may write: `retired`, and emptying another device's superseded checkpoint chunks (SYNC-79). All devices sign with the same mailbox key, so this is a rule of the protocol, not something the relay enforces.

**SYNC-67. The event.** Kind 30078 (NIP-78, addressable: the relay keeps the latest event per public key and `d`) [S3]. `pubkey` = mailbox public key. Tags: exactly `["d", <address>]`, plus `["y","h"]` on heads, plus the two pairing tags of SYNC-53. No other tag: no client name, no app name. `created_at` = the device's clock at publishing, and **strictly greater than the `created_at` it last used for that address** (if the clock has not moved on, last value + 1), because a relay keeps the lowest id, not the latest, when two versions share a second [ADR-0010 R6]. `id` and `sig` per NIP-01 and BIP-340, with fresh auxiliary randomness.

### 5.2 Head, segments, checkpoints

**SYNC-68. Head.** One per device, rewritten whenever anything below changes. Body:

```json
{ "v": 1, "sv": 4, "household": "<householdId>", "device": "<deviceId>", "epoch": 1, "rev": 7,
  "name": "Ana's iPhone",
  "segFirst": 1, "segOpen": 3, "segRev": 12,
  "ckpt": null,
  "seen": { "<other deviceId>": { "seg": 3, "rev": 2 } } }
```

- `rev` rises by 1 at every rewrite. A reader remembers the highest `rev` it has seen per device and **ignores a head with a lower one** (the relay replaying old state, T-2), noting it for SYNC-185.
- `sv` is the writer's `SCHEMA_VERSION` (SYNC-118).
- Segments `segFirst … segOpen − 1` are closed; `segOpen` is open and at revision `segRev`.
- `ckpt` is `null` or `{ "no": c, "chunks": k, "codec": 0|1, "bytes": n, "sha256": "<hex of the whole stream>", "covers": { "<deviceId>": { "seg": s, "rev": r }, … } }` (SYNC-76).
- `seen` says how far this device has merged each other device. It feeds the device list ("last synced") and nothing in the merge depends on it.

**SYNC-69. Finding heads.** Heads carry the tag `["y","h"]` so a device can ask for all heads of its mailbox, `{"kinds":[30078],"authors":[<mailbox>],"#y":["h"]}`, without knowing which devices exist (a device restored from the recovery code is unknown to the others until they see its head). This tells the relay which events are heads, which it can already infer from their size and rewrite rate (section 9.3).

**SYNC-70. Segment.** Body:

```json
{ "v": 1, "sv": 4, "device": "<deviceId>", "epoch": 1, "seg": 3, "rev": 12, "closed": false,
  "firstSeq": 412, "lastSeq": 440,
  "rows": [ ["stockEvents", { … }], ["batches", { … }] ] }
```

- `rows` are whole **authored** rows (SYNC-90) in change-log order, one per `(table, id)`: when a row changes again while the segment is open, its entry is replaced in place.
- `firstSeq`/`lastSeq` are the device's own change-log sequence numbers covered; they are the publish cursor (SYNC-81).
- A segment is **closed** when the next row would make the body exceed the largest bucket, or at 500 rows, or when a checkpoint is cut. A closed segment is published once more with `closed: true` and then never changes. A reader that has a closed segment at revision `r` rejects any other content for that address.
- An open segment is republished with `rev + 1` when it changes, debounced: 5 s after the last local write, at most 60 s after the first unpublished one (the snapshot writer's rhythm, architecture §10.4).

**SYNC-71. Publishing order.** Segment first, head second, each only after the relay's `OK` for the one before. A head therefore never points at something the relay has not accepted. A crash between the two is repaired by the next publish.

**SYNC-76. Checkpoint.** A full copy of the authored rows of every synced store, tombstones included, as one JSON document `{ "v":1, "sv":n, "household":…, "device":…, "epoch":…, "no":c, "stores": { "<table>": [rows] } }`, optionally DEFLATE-compressed as a whole (`ckpt.codec`), cut into chunks of at most 32,763 bytes. Each chunk is an envelope of type `0x03` with body codec `0x00` at `ckpt/<deviceId>/<c>/<i>`. The head's `ckpt` describes it; `covers` records, per device, the segment and revision whose content the copy includes (for the writer itself: everything up to its segment `seg` at `rev`).

**SYNC-77. When a device cuts a checkpoint.**

1. When it switches sync on (the first upload is a checkpoint).
2. When SYNC-86 says its change log can no longer supply a segment.
3. When it has more than 16 closed segments not covered by any valid checkpoint.
4. When no valid checkpoint exists in the mailbox.
5. After a schema upgrade that changed rows (its `sv` rose).

Order: publish all chunks, verify them by reading back their ids, publish the head with the new `ckpt`, then empty the previous checkpoint's addresses.

**SYNC-78. Validity.** A checkpoint is valid for a reader when every chunk is present, opens, and the reassembled stream has the stated length and SHA-256. An invalid checkpoint is skipped, never partly applied.

**SYNC-79. Compaction.** A device empties its own closed segments numbered `≤ s` once a **valid** checkpoint (anyone's) covers it up to `s`, and raises `segFirst`. A device whose checkpoint is covered component-wise by a newer valid checkpoint of another device sets its `ckpt` to `null` and empties its chunks; any device may empty chunks of such a superseded checkpoint. Target: at most two checkpoints in a mailbox at any time.

**SYNC-80. Emptying an address** = publishing an event with empty content at it (which a relay must keep as the latest version), then a NIP-09 deletion request (kind 5) for the address. On the project relay the deletion is honoured; elsewhere the empty event is what counts (ADR-0010 §5.5).

### 5.3 Cursors, gaps, pruning

**SYNC-81. Cursors** (in `meta.syncState`, SYNC-170): the **publish cursor** `meta.syncCursor` = the highest change-log `seq` contained in a segment the relay acknowledged; per other device a **read cursor** `{ seg, rev, headRev }` = the last segment revision merged.

**SYNC-82. Reading.** At each sync, and on every live head update:

1. Fetch all heads (SYNC-69). Ignore heads of another `household` or a lower `epoch`; a higher `epoch` or a `retired` marker means SYNC-163.
2. For each other device whose head moved: if its `segFirst` is at most the read cursor's `seg + 1`, fetch segments from the cursor's `seg` to `segOpen` by address and merge those whose `rev` is new, in order.
3. Otherwise there is a **gap**: fetch the valid checkpoint with the greatest coverage, merge it (a checkpoint is merged exactly like a segment: SYNC-90 makes that safe), set every read cursor to the checkpoint's `covers` where that is ahead, then continue with step 2.
4. Merge and cursor update are one database transaction per segment or checkpoint.

**SYNC-83. Never trust relay order.** Nothing depends on the order of delivery, on `created_at`, or on `since` filters. The numbers inside the ciphertext decide.

**SYNC-84. Repair.** At most once a day, and whenever a write was rejected or a segment it expected is missing, a device lists the events at its own addresses and republishes what the relay does not have (its head, its retained segments, its checkpoint). A reader that cannot get a segment a head points to retries with back-off, uses a checkpoint if one covers it, and otherwise waits for the writer's repair (ST-5 only after 24 hours).

**SYNC-85. Mailbox wiped or relay changed.** Seeing its own addresses empty, a device republishes a checkpoint and a fresh head (`rev` continues). Changing the relay in Settings does the same on the new relay; the old one is emptied (SYNC-80) if still reachable.

**SYNC-86. Pruning the local change log (ADR-0010 D12).** Architecture §7.3 rule 2 becomes: entries with `seq ≤ meta.syncCursor` may be pruned freely. If pruning to 5,000 would delete an entry that is not yet published (a device long offline), the device sets `syncState.checkpointDue = true` and prunes anyway; its next publish is then a checkpoint (SYNC-77 rule 2) and the publish cursor jumps to the newest `seq`. Nothing is lost, because a checkpoint carries every row. With sync off, pruning is as in v1.

**SYNC-87. When sync runs.** While the app is in the foreground: at start, on resume, when the network returns, after local writes (SYNC-70), and continuously through one open subscription to the heads. There is no background sync; reminders reflect what the device last merged (ADR-0010 §5.8) and are reconciled after every merge (SYNC-119).

---

## 6. Merge rules

### 6.1 Model

**SYNC-90. Authored and derived.** Every synced row has **authored** fields (what a person did) and, in some stores, **derived** fields (recalculated). Only authored fields are sent, compared and merged. After every merge, and after every local write, the pure function `derive(state)` recomputes the derived fields and applies the repairs of SYNC-108. Derived fields:

| Store | Derived fields |
|---|---|
| `batches` | `quantity`, `deletedAt`, `mergedInto`, `countCheck` |
| `products` | `mergedInto`, `needsDetails` |
| `kitReviews` | `mergedInto` |

`merge(a, b)` on authored state must be **commutative, associative and idempotent**, so that segments and checkpoints can arrive in any order, any number of times.

**SYNC-91. Stamp.** `SyncFields` gains `updatedBy: Id | null`: the `deviceId` of the device whose write produced this version (`null` for rows written before S2 and for seeds). The stamp of a row is `(updatedAt, updatedBy)`; stamps compare by `updatedAt`, then `updatedBy` (`null` lowest, then as strings), then, only if both are equal, by the canonical JSON of the authored fields. The write path (architecture §7.2) is unchanged except that it sets `updatedBy` and that it keeps bumping `updatedAt` past the version it replaces.

**SYNC-92. Clock guard (replaces the "clamp" of ADR-0010 D7).** A last-writer-wins row whose `updatedAt` is more than 24 hours ahead of the receiving device's clock is **held**: stored aside, not applied, tried again at each sync, applied once its time is within 24 hours. It is never clamped, because two devices would clamp it to different values and stop agreeing. Stock events are never held (quantities do not depend on clocks). On the project relay a device whose clock is more than 15 minutes off cannot publish at all (SYNC-124), which shows ST-8 on that device; the hold is the defence for other relays and for a tampered device.

**SYNC-93. Classes.**

| Store | Class | Rule |
|---|---|---|
| `pets`, `categories`, `locations`, `products`, `labelCorrections`, `devices` | last writer wins, whole row | SYNC-94 |
| `household` | last writer wins, whole row | SYNC-96 |
| `settings` | last writer wins per field | SYNC-96 |
| `stockEvents` | grow-only set with tombstones | SYNC-97 |
| `batches` | authored attributes last-writer-wins; quantity and liveness derived | SYNC-98 to SYNC-101 |
| `kitReviews` | per-check registers | SYNC-111 |
| `shoppingItems` | last writer wins per field group (content, basket) | SYNC-SL1 to SYNC-SL6 |

**SYNC-94. Last writer wins, whole row.** Of two versions of one id the greater stamp wins, entirely. A tombstone is a version like any other (`deletedAt` is an authored field in these stores). A row that exists on one side only is inserted, tombstone or not.

**SYNC-95. Fields a writer's version predates (the import rule carried over).** The owner decided for import (27 Nov 2026, branch `import-keep-newer-fields`, `FIELDS_SINCE`) that a file made by an older version must not reset fields it does not know. Sync applies the same idea in a form that does not depend on arrival order:

1. Every segment and checkpoint carries its writer's `sv`. Rows from a lower `sv` are lifted with `ROW_MIGRATIONS` (architecture §6.2 rule 7) before merging.
2. A field added in schema version `k` forms **era group `k`**. A write made at version `s` sets the stamp of every era group `≤ s` and leaves groups `> s` untouched.
3. Each era group is its own last-writer-wins register: its fields take the values of the version with the greatest stamp **among versions written at `sv ≥ k`**.
4. A row stores, besides its stamp, an `eraStamps` map only for groups whose stamp differs from the row's (in practice: empty).
5. If kept values no longer satisfy an invariant with the winning older fields (for example a number source without a number, label-check §5.1), the write path's normalisation fixes them, as the import rule does.

Every sync writer is at least at the version S2 introduces (`SYNC_BASE`), so the fields added in versions 2 and 3 (bags, label check) are never predated by a synced row and the rule costs nothing at launch. It exists so that the first schema change after sync ships cannot make an old phone erase a new field. Import keeps its own rule for files.

**SYNC-96. Household and settings** (owner point 3).

- `household` merges as a whole row: `adults` and `children` are bound by `adults + children ≥ 1`, and merging them separately could produce 0 and 0.
- `settings` merges **per field**: `targetDays`, `waterMlPerPersonPerDay`, `kcalPerAdultPerDay`, `kcalPerChildPerDay`, `alertThresholds` (the three as one value, because they must stay descending), `kitReviewEnabled`, `kitReviewIntervalMonths`, `waterRotationMonths`, `unitSystem`, `lookupEnabled`, `countryPresetId`. The row carries `fieldStamps: Record<field, [updatedAt, updatedBy]>`; a missing entry means the seed stamp. A write stamps only the fields it changed. Two people changing different settings both keep their change; the same setting follows the later stamp.
- The **per-device fields** `language`, `appearance`, `remindersEnabled`, `notificationTime`, `lastUsedLocationId`, `onboardingCompletedAt` are never sent and never overwritten by a merge (architecture §7.4 rule 4, ADR-0010 D11).

### 6.2 Stock

**SYNC-97. Stock events.** The set of events is the union of all events ever written. An event's fields never change, except that Undo tombstones it. Two versions of one id: the tombstoned one wins; of two tombstoned versions the earlier `deletedAt` wins. A tombstoned event never comes back.

**SYNC-98. Batches: authored attributes.** `productId` (never changes), `expiryDate`, `expiryPrecision`, `locationId`, `filledOn`, `snoozedUntil` merge together by stamp (SYNC-94 applied to these fields). **A change of quantity alone does not write a new batch version:** it writes an event, and the quantity cache is recomputed without touching the stamp. This is what stops "use 1" on one device from undoing "moved to the garage" on another.

**SYNC-99. Quantity is the sum of deltas (ADR-0010 D1, D3, D4).** For a batch, `own = Σ quantityDelta` over its events that are not tombstoned. For a fold group (SYNC-104), `sum = Σ own` over its members. Then on the survivor `quantity = max(0, sum)`, on every other member `quantity = 0`.

- `sum > 0`: the survivor is live (`deletedAt = null`).
- `sum = 0`: used up; tombstoned as in v1. If a later merge makes the sum positive (an Undo elsewhere, a late add), it is live again.
- `sum < 0` (two people each took the last can): shown as 0, tombstoned, and `countCheck = 1`; the product shows "Check the count" until a count is entered.
- A derived `deletedAt` is the greatest `occurredAt` among the group's live events, or the batch's `updatedAt` if it has none: the same on every device.
- `adjust` stays a difference: a correction to "8" writes `8 − (the sum the device saw)`. A correction on one device and a use on another both apply; the next count fixes any overlap.
- `quantityBefore` on an event is what its device saw; it is history, not an input.

**SYNC-100. Migration (S2, ADR-0010 D2).** For every batch, if the stored quantity (0 for a tombstone) differs from `own`, one `adjust` event for the difference is written, with `occurredAt` = the migration time. After it, `quantity = max(0, own)` holds for every batch, and a test proves it on the fixtures.

**SYNC-101. Operations after S2.**

1. **Use, remove, donate, discard, add to an existing batch:** an event; no batch version.
2. **Edit date or place, snooze, refill of a whole batch:** a batch version, plus the History event of v1 (`move`, `adjust` or `refill` with delta 0 and the previous values).
3. **An edit that makes two batches share a merge key** writes only the edit. The fold is derived (SYNC-104). The v1 pair of `adjust` events (−b and +b) is no longer written.
4. **Refill of part of a batch, move of part of a batch:** a pair of events (−n on the source, +n on the target) in one group, as today.
5. **Undo** tombstones the group's events (always possible: removing deltas commutes with everything) and restores the batch's previous attributes **only if its stamp is still the one the group wrote**; otherwise the attribute part is refused with "Could not undo", as today.
6. An operation on a fold group writes attribute changes to **every member**, so the group moves together.

### 6.3 Duplicates

**SYNC-103. Products.** Two products are duplicates when both are live by their authored `deletedAt` and either (a) they have the same non-null `barcode`, or (b) both have no barcode and the same name ignoring case and accents, `categoryId`, `kind`, `unit`, `unitLabel`, `volumeMl` and `massG`. In each set of duplicates the **lowest id** survives (UUIDv7: the oldest); the others get `mergedInto = survivor`. Readers treat a product with `mergedInto` as not live and its batches as the survivor's. The survivor's fields are shown; nothing is copied. If the duplicates stop being duplicates (a rename, a deletion), `mergedInto` returns to `null`.

**SYNC-104. Batches.** After resolving products through SYNC-103, batches with `own ≠ 0` that share a merge key (architecture §8.6: resolved product, `expiryDate`, `locationId`, `filledOn`) form a fold group; the lowest id survives, the others get `mergedInto = survivor`. The group shows the survivor's attributes, with `expiryPrecision = 'day'` if any member has `'day'` (§8.6 rule 6). A fold that an operation on this device creates clears the survivor's `snoozedUntil` as in v1; a fold that arises from a merge leaves it.

**SYNC-105. Categories and locations.** Two live rows with the same name ignoring case are resolved by a **repair** (SYNC-108), not a pointer: fixed ids (`cat_*`, `loc_*`) win over UUIDs, otherwise the lowest id; everything that pointed at the other row is repointed and the other row is tombstoned. The survivor keeps its own bag settings.

**SYNC-106. `mergedInto` is never authored.** It is not sent and not compared. The barcode-uniqueness check of the write path counts only products that are live and not folded. An operation on a folded product (rename, delete) is applied to every member of its set.

**SYNC-107. Deleted products** ("Delete item", branch `delete-item`). The product tombstone is a row version (SYNC-94); the discard events take its stock to 0 (SYNC-99). If, after a merge, a tombstoned product has a batch with `own > 0` (someone added stock on another device before learning of the deletion), the product is brought back by a repair: **stock that exists keeps its item.** Deleting again removes it. `meta.deletedProducts` stays device-local: Undo of a deletion works only on the device that deleted, within its window, and is refused if the product's stamp has changed since. `labelCorrections` are untouched by a deletion.

**SYNC-108. Repairs.** After a merge, in the same transaction, the device restores the invariants of architecture §4 with ordinary authored writes whose content is fully determined by the state (so every device that sees the same problem writes the same thing, and last-writer-wins settles the stamps):

| Problem | Repair |
|---|---|
| A tombstoned product has a batch with `own > 0` | write the product live |
| A tombstoned location holds a batch with `own > 0` | write the location live (the import rule of go-bag G 6: a location is deleted only when no stock is left in it) |
| A live product points to a tombstoned category | set `categoryId = cat_tools_other` (the rule for deleting a category) |
| `usualLocationId` points to a tombstoned location | set it to `null` |
| Two live categories or locations share a name | SYNC-105 |

Repairs are published like any local write. They must reach a fixed point: applying `derive` to its own result changes nothing (property P6).

### 6.4 The other stores

**SYNC-109. Locations and bags (schema version 2).** Whole row, never field by field, as go-bag G 6 says for import: the name, `isBag` and every bag setting travel together. Bag settings stay on a tombstone. A kit-review check `loc:<id>` of a deleted location stays tickable.

**SYNC-110. Label check (schema version 3).** `sizeSource`, `energySource`, `massKind`, `checkedAt` and `dismissedFlags` are ordinary product fields: they follow the product's stamp. `labelCorrections` has the barcode as id, so two devices correcting the same barcode merge by stamp; its tombstone ("Use the Open Food Facts values") is a version like any other. `needsDetails` is derived. `suggestionState = 'available'` on a device that has no cached lookup for the barcode is shown as `'none'` until that device has looked the barcode up itself; the stored value is not changed.

**SYNC-111. Kit reviews (ADR-0010 D8).** `KitReview` gains `undone: Record<KitCheckId, IsoInstant>` beside `done` (today an untick deletes the key, which a merge cannot tell from "never ticked"). A check is ticked when `done[k]` is later than `undone[k]`. Merging two versions of one review: `done[k]` and `undone[k]` each take the later instant; `completedOn` is the earlier non-null one; `note` and the row's own tombstone follow the stamp; `checkIds` are frozen and equal. Across reviews: among reviews in progress, the lowest id survives and the others get `mergedInto`; a review in progress whose `startedOn` is not after the `completedOn` of a completed review is folded into that one. A survivor's ticks are the union over its group. The "at most one in progress" check of the write path counts only reviews without `mergedInto`.

**SYNC-112. Pets.** Whole row by stamp. No automatic folding: two devices that each added a dog cannot be told from two dogs. The join rule (SYNC-114) prevents the common case.

**SYNC-113. Never synced.** `scanCache`, `pendingLookups`, `reminders`, `changeLog`, `meta` (including `syncState`, `deletedProducts`, `bagSplitDismissed`, `notificationState`, `shopping`), the snapshot files, the per-device settings fields.

**Shopping list (schema version 4), sync (1.x).** The shopping list shipped in v1 without sync
([`../design/shopping-list.md`](../design/shopping-list.md) SL 9, built 2 Dec 2026); these are the rules
the sync release applies to its store, as SL 9.4 proposed. Not built until sync is.

**SYNC-SL1. Class.** `shoppingItems` is last writer wins **per field group**, two groups per row, each
with its own stamp (the mechanism of SYNC-96 for settings):

| Group | Fields |
|---|---|
| content | `kind`, `name`, `categoryId`, `productId`, `anyProduct`, `quantity`, `replacesBatchId`, `deletedAt` |
| basket | `checkedAt`, `leftOut` |

Two people in the same shop tick different lines: different rows, no conflict. One ticks a line while
the other changes its amount: different groups, both kept. Both tick the same line: the later stamp,
same result.

**SYNC-SL2. Fixed ids.** `auto` rows have the same id on every device (`water_home`, `rep_<productId>`,
`ess_<essentialId>`, `water_<bagId>`), so two devices ticking "water" merge into one row instead of two.

**SYNC-SL3. Nothing worked out travels.** Each device computes the lines from the merged stock. Two
devices can differ for a moment (one has not received an add yet, or is a day ahead); they agree once
the stock has merged.

**SYNC-SL4. Repairs.** A `product` row whose product is tombstoned after a merge is tombstoned (a
deterministic repair, SYNC-108). A row pointing at a folded product (`mergedInto`, SYNC-103) is read as
pointing at the survivor.

**SYNC-SL5. Clean-up** of stale `auto` rows (SL 9.1) is an ordinary write. The 24-hour age keeps a
device whose date is a day behind from deleting a tick another device just made.

**SYNC-SL6. Never synced:** `meta['shopping']` (which phone is in shop mode, its scope and the queue
size).

### 6.5 Joining, import, versions

**SYNC-114. Joining a household with data already on the device** (owner point 4). A device that links to a `householdId` it has never belonged to (a first link, a restore, SYNC-33) and is not empty (`isEmptyDevice`, architecture §10.5.3 I2) first writes a safety copy (a `pre-sync` snapshot file on native; an offered export on the web), then asks:

| Choice | Effect |
|---|---|
| **Use the household's data** (the default) | the device's synced stores are replaced by the household's state; its per-device settings stay |
| **Add this device's items to the household** | the household's state is taken first; then what only this device has is added, with the matching of import rule I3 |

For "Add": the household's `household`, `settings` and `pets` replace the device's. A row whose id the household already has takes the household's version, and the device's own events for a batch the household already has are tombstoned (two histories of one batch that were kept in step by export and import are not a clean record of deltas, and adding them would count stock twice). The device's locations, categories and products that match a household row by I3 (id, then name; for products id, barcode, then name and category) are remapped to the household's ids and their duplicates tombstoned. Everything else (products, batches, events, label corrections, completed kit reviews the household lacks) is published as this device's contribution. The screen says what "Add" means: "Choose this only if this device holds items that are not in the household yet. Items both have will be counted twice."

A device re-linking to a household it belonged to (same `householdId`, after a reset) is not asked: its history is the household's own, and it merges normally.

**SYNC-115. Import and export under sync (ADR-0010 D13).** Import keeps its preview and its rules; what it writes goes through the write path and travels like any other change. To set a batch to an imported quantity it unions the file's events and then writes one `import` event for the remaining difference. "Keep both" stays a manual choice. Restore mode (I2) on a synced device writes through the write path too. The export format gets `schemaVersion` = `SYNC_BASE` with the new fields; a file still contains the derived fields (it is a snapshot of one device) and an importer recomputes them.

**SYNC-117. No echo.** Applying a merge writes change-log entries marked `origin: 'remote'`; the publisher skips them, the snapshot writer does not. Repairs are `origin: 'repair'` and are published. Recomputing derived fields writes no change-log entry and no stamp.

**SYNC-118. Different app versions.** A device never merges a body whose `sv` is higher than its own `SCHEMA_VERSION`: it stops reading, keeps publishing, and shows "Update MyPrepstock on this device to keep syncing" (ST-7). Bodies with a lower `sv` are lifted (SYNC-95). A body with an unknown `v` is skipped and reported as ST-7.

**SYNC-119. After a merge.** In this order: `derive` and repairs (same transaction), notification reconcile (architecture §10.3.4), the snapshot trigger. The UI updates through live queries as for a local write. A merge that changes more than 20 products shows nothing by itself; Settings › Sync shows "Last synced" and the device it came from.

### 6.6 Properties the S3 tests must check

**SYNC-116.** With `fast-check`, 2 to 5 simulated devices, random operations (every operation of `data/operations`, including Undo, delete item, edit to a collision, kit-review ticks and unticks, settings edits), random partitions, duplication, reordering and delay of segments and checkpoints:

| # | Property |
|---|---|
| P1 | **Convergence.** Once every device has merged every segment (in any order), all authored state is equal, and so is all derived state. |
| P2 | `merge` is commutative, associative and idempotent on authored state; merging a checkpoint equals merging the segments it covers. |
| P3 | **No lost decrement.** For every fold group, `quantity = max(0, Σ deltas of all events ever written and not undone)`. Two devices that each use 1 of 12 end at 10. |
| P4 | Folding is deterministic: the same set of rows gives the same survivors on every device, whatever the order of arrival. |
| P5 | After `derive`, the invariants of architecture §4 hold: one live unfolded product per barcode, no two live unfolded batches with one merge key, live batch → live product and live location, unique live category and location names, at most one unfolded review in progress. |
| P6 | Repairs reach a fixed point in a bounded number of exchange rounds (at most 3 in the generated cases) and `derive(derive(s)) = derive(s)`. |
| P7 | A tombstoned event never returns; an event's delta is counted at most once. |
| P8 | The era rule (SYNC-95) is independent of order, tested with a synthetic field added at `SYNC_BASE + 1`. |
| P9 | Applying a merge creates no publishable change except repairs: two devices in sync exchange nothing further. |
| P10 | Joining with "Use the household's data" leaves the household unchanged; joining with "Add" changes no row the household already had. |
| P11 | A held row (SYNC-92) changes nothing until its time, and is applied identically on every device afterwards. |

---

## 7. Relay

### 7.1 The relay and its write policy

**SYNC-120. Authentication (NIP-42).** The relay sends `["AUTH", <challenge>]`; the client answers with a signed kind 22242 event carrying the tags `relay` (the relay URL) and `challenge`, with `created_at` within about 10 minutes of now [S1]. The client signs it with the mailbox key (or the one-time pairing key, SYNC-50). The client signs a challenge only for the relay it meant to connect to and only once per connection. NIP-42 is marked `draft optional` but is what NIP-78 tells relays to require for kind 30078 [S1][S3].

**SYNC-121. Software and configuration.** strfry, as ADR-0010 decided, behind the server's reverse proxy for TLS. Required settings (key names read from strfry's `strfry.conf` on its `master` branch [S5]):

| Setting | Value | Why |
|---|---|---|
| `relay.auth.enabled`, `relay.auth.serviceUrl` | on; the public `wss://` URL | NIP-42 |
| `relay.auth.restrictedReadKinds` | `30078` | reading needs authentication |
| `relay.auth.restrictReadToInvolvedPubkey` | on | a connection may read only events it authored or that tag it with `p` (the pairing answer) |
| `relay.writePolicy.plugin` | the policy program (SYNC-122) | everything below |
| `events.maxEventSize` | 65,536 (default) | SYNC-63 |
| `events.rejectEventsNewerThanSeconds`, `events.rejectEventsOlderThanSeconds` | 900 and 900 | SYNC-92, SYNC-124 |
| `relay.logging.dumpInAll`, `relay.logging.invalidEvents` | off | no content or addresses in logs |

**Risk for S9.** The read restrictions were merged into strfry in August 2026 and no tagged release containing them could be confirmed from this session [S6]. S9 must build from a commit that has them, pin it, and prove with a test that an unauthenticated client and a client authenticated as another key both get nothing. If that cannot be shown, S9 stops and reports: a relay that serves every household's blobs and timing to anyone is not acceptable (T-6), and the fallback is a small authenticating proxy or another relay with the same interface.

**SYNC-122. Write policy.** strfry hands each incoming event to the plugin as a JSON line with `event`, `receivedAt`, `sourceType`, `sourceInfo` and, after NIP-42, `authed` (the authenticated public key); the plugin answers `accept`, `reject` (with a message) or `shadowReject` [S4]. The policy, in order:

1. Reject unless `authed` is present and equals `event.pubkey` (`auth-required: sign in to this relay`).
2. Accept only kind 30078, and kind 5 from the same key (deletion of its own events; always allowed, SYNC-148).
3. For kind 30078: exactly one `d` tag of 32 lower-case hex characters; optionally `["y","h"]`; or the pairing form (`d`, one `p`, one `expiration` at most 900 s ahead). Any other tag: reject. `content` must be empty or base64 of at most 43,732 characters.
4. **Entitlement** (section 7.2): the key must be `active` or `grace`, else `restricted: plan-required` or `restricted: plan-expired`. Exception: a pairing-form event with content of at most 2,048 characters is accepted from any authenticated key, at most 10 per hour per source address, so that a household on its own relay can still link a device through the project relay named in a QR.
5. **Quota:** the bytes stored for the key, after this event replaces the previous one at its address, must be at most **5,000,000**, and its addresses at most 600; else `restricted: quota`. The plugin keeps `(pubkey, d) → size` for this.
6. **Rate:** at most 120 events per minute per key (`rate-limited: slow down`).

The machine-readable prefixes are those of NIP-01 and NIP-42; the client maps the words after them to states (section 10).

**SYNC-123. Relay information (NIP-11).** The relay publishes its limits (`max_message_length`, `max_content_length`, `auth_required`, `restricted_writes`). The app reads them for the project relay and, on native, for a user's own relay; the web app does not fetch NIP-11 from a user's relay (it would need `https:` to any host in the Content Security Policy) and instead uses a largest bucket of 16,384 bytes there and halves it again if the relay answers "too large".

**SYNC-124. Clock.** With both age limits at 900 s, a device whose clock is more than 15 minutes off cannot publish to the project relay; the rejection maps to ST-8. Nothing else about relay time is used.

**SYNC-125. Retention.** (a) 90 days after a plan's `expiresAt` the mailbox is deleted (ADR-0011 §3). (b) As a backstop for entitlements that never expire (the owner's own, test codes), a mailbox with no accepted write for 18 months is deleted (ADR-0010 decision 8). (c) Expired pairing events are removed by their `expiration` tag *(strfry's handling of NIP-40 to be confirmed in S9)*. A daily job does (a) and (b) and removes the plugin's size records with them. Devices keep everything, so a deleted mailbox is refilled by SYNC-85 if the household becomes entitled again.

**SYNC-126. No IP logs.** The source address is used in memory for rate limits only. It is not written by the relay, the plugin, the entitlement service or the reverse proxy's access log for these hosts. S9's acceptance test connects from a known address and searches every log and data file for it.

**SYNC-127. Backups** (owner rule: anything served has automatic backups). Nightly: the relay's events and the entitlement table, encrypted before they leave the server, copied off the server, kept 30 days; a restore is drilled before launch and twice a year. Consequence stated in the privacy policy: a deleted mailbox can remain in backups for up to 30 days. What is backed up is ciphertext plus the entitlement table of SYNC-140.

**SYNC-128. Other limits.** One kind, authentication and size caps mean a stranger can store nothing; a connection that does not authenticate within 10 seconds is closed; connections per source address are limited at the proxy.

### 7.2 Entitlement

**SYNC-140. What the relay knows about a paying household.** One record per purchase:

| Field | Content |
|---|---|
| `id` | a hash (SYNC-143, SYNC-144) |
| `source` | `apple` or `code` |
| `plan` | `personal` or `family` |
| `expiresAt` | instant |
| `mailbox` | the mailbox public key it is bound to, or none |
| `boundAt`, `moves` | when it was bound, and the times of the last moves (for SYNC-146) |
| `revoked` | set by a refund |

No email, name, payment data, device data or IP address. Not the Apple transaction id itself and not the activation code: only their hashes.

**SYNC-141. Interface.** A small HTTPS service on the relay's host, same origin as the relay, path prefix `/v1/entitlement`. Every request is authenticated with NIP-98: an `Authorization: Nostr <base64 event>` header whose event is kind 27235 with tags `u` (the absolute URL) and `method`, a `payload` tag (SHA-256 of the body) for requests with a body, and `created_at` within 60 seconds [S2], signed by the mailbox key. That proves control of the mailbox without an account.

| Request | Body | Effect |
|---|---|---|
| `GET /v1/entitlement` | — | the status (SYNC-142) |
| `POST /v1/entitlement/apple` | `{ "jws": "<signed transaction>" }` | SYNC-143 |
| `POST /v1/entitlement/code` | `{ "code": "MPS-…" }` | SYNC-144 |
| `POST /v1/entitlement/move` | `{ "to": "<new mailbox key>", "proof": "<signature by the new key over the old key>" }` | SYNC-146 |

Answers are JSON; errors use a short `error` word (`invalid`, `expired`, `revoked`, `used`, `limit`, `unavailable`). The service keeps no request log beyond counters.

**SYNC-142. Status.** `{ "status": "none" | "active" | "grace" | "expired", "plan": …, "expiresAt": …, "graceUntil": …, "deleteAfter": … }`. The app asks at sync start at most once an hour and after any `restricted:` answer, caches the result in `meta.syncState`, and never blocks on it.

**SYNC-143. Apple.** The app sends the transaction's JWS as StoreKit gives it. The service verifies, with Apple's own server library (`SignedDataVerifier`) [S11]: the `x5c` certificate chain up to the pinned **Apple Root CA G3**, the signature made with the first certificate's key, the app's bundle id, `environment = Production` (Sandbox only on a staging relay), a `productId` among the four subscription products of ADR-0011 (which gives the plan), no `revocationDate`, not upgraded away, and `expiresDate` in the future or within the grace of SYNC-147 [S11][S12]. Record id = `SHA-256("mps/entitlement/v1/apple:" + originalTransactionId)`, hex; `expiresAt = expiresDate`. Renewals: the app presents the newest transaction whenever StoreKit reports one and when the cached expiry is less than 3 days away; in addition the service should receive App Store Server Notifications (version 2) and update the record by the same hash on renewal, expiry, refund and revocation, so a refund takes effect even if the app is never opened *(the notification field details could not be read from Apple's pages in this session; ADR-0011 task 3 checks them against the library)*. No `appAccountToken` is set: it would tie a purchase to a household for no benefit.

**SYNC-144. Activation codes.** Format: `MPS-` and five groups of five characters from the Crockford base32 alphabet (no I, L, O, U): 125 random bits. Normal form: hyphens and spaces removed, upper case. Record id = `SHA-256("mps/entitlement/v1/code:" + normal form)`, hex. With 125 bits of entropy a plain hash is enough: guessing is not feasible, so the table is useless to a thief. The checkout (ADR-0011 task 5) creates the code, shows it to the buyer and gives the relay only the hash, the plan and a validity of 365 days. Activation binds the record to the mailbox and sets `expiresAt` = now + 365 days, or the household's current `expiresAt` + 365 days if it has an active code (renewal). A code is used once: a second activation by another mailbox answers `used`, except through SYNC-146. A refunded code is `revoked`.

**SYNC-145. Binding.** A record is bound to at most one mailbox. A mailbox may hold several records; its status comes from the one with the latest `expiresAt` that is not revoked.

**SYNC-146. Moving a binding.** "Reset sync" changes the mailbox key, so the device that resets calls `move`, signed by the old mailbox key, with a proof by the new one. As a fallback (every device was reset or lost), presenting the same Apple transaction or code under a new key moves the binding too, at most 3 times in 30 days (`limit` after that). A removed device still knows the old key and could try to move the plan first; presenting the credential again takes it back, and it cannot read any data either way (T-10).

**SYNC-147. Grace.** For 7 days after `expiresAt` the status is `grace`: writes are accepted and the app shows ST-6a. If Apple reports a longer billing grace period, that date is used instead. A revoked record has no grace.

**SYNC-148. When a plan has ended.** Writes of kind 30078 are rejected (`restricted: plan-expired`); reading and deletion stay allowed until the mailbox is deleted (SYNC-125 a). On the device: **sync pauses and nothing else changes.** Local data is complete and editable, changes queue in the change log as when offline (SYNC-86 keeps that bounded), and Settings shows ST-6b with the way to renew. When the household is entitled again, sync resumes from the queue with no user action, and from a checkpoint if the mailbox was deleted meanwhile.

**SYNC-150. Plan limits.** The relay sees one mailbox and cannot count people or devices. "Personal" and "Family" differ in what the app offers (phase 2 invites), not in anything the relay enforces. This is stated so that nobody designs a server-side member limit that cannot exist.

**SYNC-151. "Use my own relay"** (ADR-0011 D15). With a user-chosen relay the app makes **no** entitlement request and contacts no project host for sync; no plan is needed and no purchase screen is shown on the sync path. The relay's own rules apply. If it does not require authentication, the app warns once: "This relay lets anyone download your encrypted data. It cannot be read without your key, but its size and timing are visible." Pairing through the project relay (SYNC-122 rule 4) is the one contact that can remain, and it is avoided by naming the own relay on the new device.

**SYNC-152. What entitlement costs in privacy.** It links a mailbox to the *hash* of a purchase. For Apple purchases the project cannot go from that to a person. For a code bought by card, the payment provider holds the buyer's email and the checkout must keep "payment → code hash" to be able to revoke a refunded code, so the operator could in principle connect an email to a mailbox (never to its contents). Bitcoin purchases have no email. Owner point 5 proposes how long that link is kept.

**SYNC-153. On the device.** An Apple purchase stores nothing (StoreKit is the source). A typed code is kept in secure storage on the device where it was typed, shown in Settings › Sync › Plan, and **not synced**, so a removed device does not carry it away.

---

## 8. Device list and removal

**SYNC-160. The `devices` store (ADR-0010 D10, synced, id = `deviceId`).**

| Field | Content |
|---|---|
| `name` | 1 to 40 characters, editable on any device |
| `platform` | `'ios' \| 'android' \| 'web'` |
| `deviceKey` | the public device key, base64 (SYNC-26) |
| `addedOn` | `LocalDate` |
| `lastSeenOn` | `LocalDate`, written by the device itself at most once a day |
| `removedAt` | instant or `null` |
| `memberId` | `null` in phase 1 |

Each device writes its own row; any device may rename or mark another as removed.

**SYNC-161. The list** (Settings › Sync › Devices) shows name, platform, "this device", added and last-seen dates. Last seen comes from the row, never from the relay.

**SYNC-162. A device name is user data**: it is inside the ciphertext only, and the default ("iPhone", "MacBook, Chrome") contains nothing personal.

**SYNC-163. "Reset sync" (phase 1's way to remove a device, ADR-0010 §8.3).** On the device that resets, with the network up:

1. Make a new `HS`; `epoch + 1`; same `householdId`; show the new recovery code with SYNC-43 and SYNC-45.
2. Publish a checkpoint and head under the new mailbox, with only this device in `devices` (the others are marked removed).
3. Move the entitlement (SYNC-146).
4. In the old mailbox: publish the **retired marker** (type `0x06`, at `retired`, body `{ "v":1, "household":…, "epoch": old, "retiredAt": …, "deleted": false }`), empty every other address (SYNC-80).
5. The other devices, at their next sync, read the marker (or a refusal after the old mailbox is gone), stop syncing, keep all local data and their unpublished changes, and show ST-9 "This device was unlinked. Link it again." Linking again is SYNC-58 without the join question.

A device that is never linked again keeps what it had up to the reset and gets nothing after it.

**SYNC-164. "Stop syncing on this device."** The device marks its own row removed, publishes, then removes its secrets (SYNC-35). Local data stays. The other devices continue. The screen says: "If you are giving this device away, also use Reset sync on another device", because the departing device knew the household secret.

**SYNC-165. "Stop syncing and delete synced data."** With an explicit confirmation: publish the retired marker with `"deleted": true`, empty every address of the mailbox, send deletion requests, then do SYNC-164 on this device. Other devices stop at their next sync and keep their local data. The entitlement stays bound to nothing and can be used to start again. The confirmation says that copies in the relay's backups disappear within 30 days.

**SYNC-166. "Delete all data" on a synced device** first performs SYNC-164 (it never sends tombstones for the household's rows), then proceeds as in v1.

**SYNC-167. Phase 2 hook: automatic rotation.** The removing device makes the new `HS` and, for each remaining device, publishes a type `0x05` envelope at `rot/<deviceId>` in the old mailbox, encrypted to that device's `deviceKey` with the construction of SYNC-52 (a one-time key pair, salt = the old mailbox public key bytes, labels `mps/sync/v1/rotation-key`), containing the body of SYNC-53. Devices move without being linked again. Phase 1 does not implement this; it only keeps the names free.

**SYNC-168. Lost or stolen device.** From another device: Reset sync. With no other device: restore with the recovery code on a new one, then Reset sync. The thief keeps what was on the device (as in v1) and loses the mailbox.

**SYNC-170. Device-local sync state** (`meta.syncState`, ADR-0010 D9; never exported, never synced, no secret): `enabled`, `householdId`, `epoch`, `fingerprint`, `relays`, `ownRelay` flag, `deviceName`, read cursors, last head revisions per device, own head and segment counters, last `created_at` per own address, `checkpointDue`, `lastSyncAt`, `lastError`, cached entitlement status, `recoveryConfirmedAt`, held rows (SYNC-92). `meta.syncCursor` keeps its v1 name.

---

## 9. Threat model

Consistent with ADR-0010 §6.1 and §8; where this section is more precise, it governs.

### 9.1 Assets

| # | Asset | Why it matters |
|---|---|---|
| A1 | The inventory: products, quantities, dates, places, household size, pets, notes | says what a household stores and where |
| A2 | The household secret and recovery code | read and write access to A1, now and later |
| A3 | Integrity of the data: no silent loss, rollback or corruption | the app is for emergencies |
| A4 | Availability of local use | must never depend on a server |
| A5 | Who the household is: the link between a mailbox and a person | pseudonymity is part of the promise |
| A6 | The paid plan | the household's access to the relay |

### 9.2 Adversaries

| # | Adversary | Can | Mitigation | What remains |
|---|---|---|---|---|
| T-1 | **Relay operator, the host, a stolen relay database or backup** | read everything stored; see connections | end-to-end encryption (SYNC-60); opaque addresses (SYNC-66); padding (SYNC-63); no IP logs (SYNC-126); only hashes of purchases (SYNC-140) | the metadata of 9.3; a link from a card purchase to a mailbox (SYNC-152) |
| T-2 | **A relay that tampers, replays or withholds** (ours if compromised, or any other) | drop, reorder, replay old events, serve different devices different things | AES-GCM with the address and type in the AAD; signatures; `rev` counters inside the ciphertext reject older heads and changed closed segments; checkpoints carry a hash; devices re-upload (SYNC-84) | it can deny service (sync pauses, the app works) and can keep a device on a stale but valid view while it wants to; such a device still merges correctly later |
| T-3 | **Network observer** | see that a device talks to the relay, when, and how much | TLS | traffic timing and volume |
| T-4 | **Stolen or lost device, unlocked or broken into** | read the local database (as in v1) and the household secret; act as that device | OS device encryption and lock; secure storage (SYNC-27); Reset sync from another device (SYNC-163) | everything up to the reset; on the web, less protection (T-9) |
| T-5 | **Stolen recovery code** (paper, password manager, a shared PDF or photo) | the same as a linked device, from anywhere, unnoticed | the warning (SYNC-46); off by default in print (SYNC-47); a device list cannot show a silent reader, so the code screen offers Reset sync (SYNC-49) | **a reader who only reads leaves no trace**; this is the main residual risk and the reason the code is treated like a password |
| T-6 | **Another household, or any stranger** | connect to the relay | authentication; reads limited to one's own events (SYNC-121); one kind, quotas, rate limits (SYNC-122) | abuse costs the operator some disk; if read restriction failed, every mailbox's blobs and timing would be exposed, which is why S9 must prove it |
| T-7 | **A malicious relay chosen by the user** ("own relay") | T-1 and T-2, plus it chose itself | the same cryptography; the client sends nothing but SYNC-65; it signs a challenge only for the relay it connected to; no project host is contacted | the user's IP address and timing go to whoever runs it; the web app must allow `wss:` to any host (T-9) |
| T-8 | **Someone who sees the pairing QR or link** | answer first with their own household secret | two confirmations with a six-digit comparison code (SYNC-54); single use; 5-minute life; a second answer aborts | a person who taps "Yes" without looking |
| T-9 | **Code running in the web app's origin** (a compromised deployment, a malicious extension) | use the keys while the page is open; ask for an unwrap; with `wss:` allowed, send data out | the strict Content Security Policy of architecture §15.2 (no inline or remote script); non-extractable keys; no third-party script | a compromised origin reads everything, as it already can read the local database in v1. `wss:` in `connect-src` widens where it could send it; this is the cost of decision 7 |
| T-10 | **A removed device or former member** | keeps the old secret, old data and the old mailbox key | new secret, new mailbox, old one emptied (SYNC-163); the plan is moved, and can be taken back with the purchase (SYNC-146) | data up to removal; a short tug over the plan |
| T-11 | **A malicious member of the household** | read and delete everything | out of scope: they are entitled to the data | other devices' local copies, snapshots and export limit the damage |
| T-12 | **Flaws in our own construction or in a bundled library** | — | platform primitives only (SYNC-20); one audited signature library; fixed derivation labels; vectors (SYNC-190); property tests (SYNC-116); an independent review (S12) | residual, as with any protocol of our own; **no forward secrecy**: a leaked household secret reads past and future data until a reset |
| T-13 | **A wrong or hostile clock** | win every last-writer-wins conflict | stamps bump past what they replace; quantities ignore clocks; the relay's 15-minute window; the 24-hour hold (SYNC-92) | a clock wrong by less than the window still wins conflicts on the rows it touches |
| T-14 | **Legal or other pressure on the operator** | demand what the relay has | it has ciphertext, the metadata of 9.3 and the table of SYNC-140 | that metadata |

Never done: no key or secret in the repository or CI; no user's or owner's Nostr `nsec` asked for, stored or used; no analytics about sync; no recovery by the project.

### 9.3 What metadata leaks

| Observer | Learns | Does not learn |
|---|---|---|
| Relay operator and host | that a mailbox (a random key) exists; how many addresses it has and each one's size bucket; which events are heads; when each is written, so roughly when someone in the household uses the app; the number of checkpoint chunks, so a size class of the inventory; a rough count of devices (one head each); the plan and its expiry; while connected, the IP address | any product, quantity, date, place, name, barcode, language, household size, device name; who the household is |
| The payment side | Apple: that an Apple account bought a plan (Apple's data). Card: the buyer's email at the payment provider, linkable to a code hash for as long as SYNC-152 allows. Bitcoin: nothing personal | the mailbox contents |
| Network observer | that the device contacts the relay host, when and how much | everything else |
| Another household | nothing | — |

Reducing it further (per-device mailboxes, cover traffic, an anonymising network) is out of scope (SYNC-4). A user who wants the operator to learn nothing uses their own relay.

---

## 10. Failure and offline behaviour

**SYNC-180. Sync never blocks.** No screen waits for the network, no write waits for a publish, no start-up step waits for the relay. All sync work is off the interaction path (a worker where the platform allows, otherwise chunked with yields); a merge transaction covers one segment or checkpoint at a time; the budget is: applying 2,000 rows takes under 2 seconds on the reference phone and never blocks input for more than 100 ms (measured in S6 with `npm run budget`).

**SYNC-181. Being offline is not an error.** No toast, no banner, no badge. Settings › Sync shows "Waiting for a connection" and the time of the last sync. Changes queue in the change log.

**SYNC-182. Retries.** Reconnect with exponential back-off: 1 s doubling to 5 minutes, ±20% jitter, reset on success and when the app returns to the foreground. A publish that the relay rejects for a stated reason is not retried until the reason changes.

**SYNC-183. Where errors appear.** One status row in Settings › Sync, always. A small indicator on the Settings tab only for states that need the user (marked ● below). A dialog only as the direct result of something the user just did (pairing, restore, reset). Never a notification.

**SYNC-184. Interrupted work.** Every step is restartable: a publish cut off is repeated (SYNC-71); a merge is one transaction; pairing that is interrupted leaves no secret behind on N; a reset that stops after step 2 of SYNC-163 continues at the next start (`syncState` records the step) and the old mailbox stays valid until step 4.

**SYNC-185. Bad data.** An envelope that does not open, a head with a lower `rev`, a body that fails validation (the same validators as import, architecture §10.5.4): skipped, counted in `syncState.lastError`, retried after the writer's next publish, never partly applied, never shown as a dialog. If the same address fails for 24 hours, ST-5.

**States for S7** (texts are drafts for the designer; S8 puts them in `en` and `pt-PT` together):

| # | State | Cause | What the user sees | Needs action |
|---|---|---|---|---|
| ST-0 | Off | sync never switched on | "Sync with another device" entry (plan screens: ADR-0011) | — |
| ST-1 | Setting up | first checkpoint, join, restore | progress with counts; the app is usable behind it | — |
| ST-2 | Up to date | — | "Synced just now" / "Synced 5 minutes ago", device list | — |
| ST-3 | Syncing | publish or merge running | the same row with a spinner; no blocking | — |
| ST-4 | Waiting for a connection | offline, relay unreachable (under 24 h) | "Waiting for a connection. Last synced 2 hours ago." | — |
| ST-5 | Cannot reach the relay / data missing | unreachable for 24 h, or SYNC-185 for 24 h | "Sync has not worked since yesterday. Your data on this device is safe." with "Try again" and, for an own relay, its address | ● |
| ST-6a | Plan ending | status `grace` | "Your plan ended on 3 May. Sync stops on 10 May." with Renew | ● |
| ST-6b | Paused: plan ended | status `expired` or `none` | "Sync is paused. Everything on this device still works. Renew to sync again." | ● |
| ST-7 | Paused: update needed | SYNC-118 | "Update MyPrepstock on this device to keep syncing." | ● |
| ST-8 | Paused: clock | SYNC-124 | "The date or time on this device looks wrong. Sync continues when it is corrected." | ● |
| ST-9 | Link again | SYNC-33, SYNC-163 | "This device is no longer linked. Your data on it is safe. Link it again to sync." | ● |
| ST-10 | Storage full | `restricted: quota` | "Your synced data has reached the limit for this relay." with what to do (a fresh checkpoint is tried first, automatically) | ● |
| ST-11 | Restore found nothing | wrong or retired code, deleted mailbox | "No synced data was found for this code." and, if the marker says so, "It was replaced on 3 May 2027 by a newer code." | in flow |
| ST-12 | Recovery code not confirmed | SYNC-45 not finished | "Finish saving your recovery code to start syncing." | ● |
| ST-13 | Linking failed | timeout, wrong numbers, two answers, an old QR | "Linking was stopped. Start again." with the reason in one line | in flow |
| ST-14 | Not available here | SYNC-20a, or the relay refuses this app version | "Sync is not available on this device." | — |
| ST-15 | Check the count | SYNC-99, a negative sum | on the item: "Check the count" | on the item |

---

## 11. Changes to `docs/architecture.md`

Applied in this branch, each marked **Sync (1.x)** so a reader of the v1 spec is not misled. The v1 text is unchanged except for pointers.

| Section | Change |
|---|---|
| §4 intro | a note that sync (1.x) adds `updatedBy`, derived fields and a `devices` store, with a link here |
| §4.14 | `meta.syncState` listed as 1.x |
| new §4.16 | "Sync (1.x): data-model changes" summarising SYNC-91, SYNC-90, SYNC-96, SYNC-111, SYNC-160 |
| §7 intro and §7.4 | a pointer: the "future sync" of §7.4 is now specified here; where they differ this spec governs for 1.x |
| new §7.5 | "Sync (1.x)": the rules that change §7.2 to §7.4 (stamp, quantity as a sum, pruning, no echo) |
| §15.1 | new **§15.4 Sync (1.x)** with calls N3 (relay) and N4 (entitlement); N2 is the label-reading download (ADR-0009) |
| §15.2 | the Content Security Policy additions, in §15.4 |
| §15.3 | the privacy-policy statements that change, in §15.4 |

---

## 12. Brief index for S2 to S12

Each brief cites these rules and must pass these acceptance tests. "All of section n" means every rule in it.

| Task | Cites | Acceptance tests |
|---|---|---|
| **S2** Data-model migration | SYNC-90, 91, 95 (storage of `eraStamps`), 96 (`fieldStamps`), 97 to 101, 103 to 108 (fields and `derive` plumbing only), 111 (`undone`), 113, 115, 117, 160, 170, 86 | v1, v2 and v3 fixtures migrate; after migration `quantity = max(0, own)` for every batch and an `adjust` appears only where needed (SYNC-100); every existing test passes; a "use" writes no batch version (SYNC-98); Undo per SYNC-101 rule 5; export and import round-trip at the new `schemaVersion`; queries hide rows with `mergedInto`; no secret field exists in any store |
| **S3** Merge engine | all of section 6 | properties P1 to P11 (SYNC-116) hold for 5 simulated devices with at least 1,000 runs each in CI; named examples: 12 − 1 − 1 = 10; edit-to-collision then concurrent use; delete item with a concurrent add; two reviews in progress; untick against tick; settings edited on two devices; a held future row |
| **S4** Keys and encryption | SYNC-20 to 36, 40 to 42, 50 to 56 (crypto only), 60 to 67, 190 to 192 | every value in `vectors.json` reproduced on Node, Chromium and WebKit; negative vectors fail; two encryptions differ; no secret in IndexedDB on native (test reads every store and file); wrapped key on web is non-extractable; `crypto.subtle` present on iOS 15 and Android (SYNC-20a) or the task reports; bundle check: no cipher or KDF in bundled code |
| **S5** Relay client | SYNC-67, 69, 71, 80, 82 (transport), 83, 120, 122 (messages), 123, 124, 180 to 182 | against strfry in CI: authenticate, publish, replace an address, subscribe to heads, reconnect with back-off; same-second rewrite gets a later `created_at`; each `restricted:` and `auth-required:` answer maps to its state; offline is silent; no request to any other host |
| **S6** Journal and checkpoints | SYNC-68 to 87, 117 to 119, 163 (marker handling), 180, 184, 185 | the fault tests of ADR-0010 §9: relay down, relay wiped (SYNC-85), dropped, duplicated and reordered events, replayed old head, corrupted envelope, app killed mid-publish and mid-merge, clock ± 1 day, a device 6,000 changes behind (SYNC-86); compaction keeps at most two checkpoints; first sync of 2,000 rows within budget (SYNC-180) |
| **S7** Design | SYNC-43 to 49, 53, 54, 57, 59, 114, 151, 161, 163 to 165, 183, the state table of section 10 | an artboard for every ST state, both pairing confirmations, the recovery screens with the exact text of SYNC-46, the join question with the wording of SYNC-114, the device list, reset and delete confirmations; light and dark; phone and desktop web |
| **S8** Screens | the same as S7, plus SYNC-44 (platform calls), 45, 47, 48, 58 | every state of S7 reachable in tests; `en` and `pt-PT` together, then the other eight; the QR scanner mode reads both QR formats; password-manager offers tested on an iPhone, a de-Googled Android phone and two desktop browsers, with the result recorded per platform; print page per SYNC-47 |
| **S9** Relay deployment | SYNC-120 to 128, 140 (storage), 148 (read and delete stay allowed) | a stranger's event of another kind, an unauthenticated read and a read as another key are all refused; quota, rate and size limits hit in a test; no source address in any log or file (SYNC-126); restore drill done; expiry job tested with a shortened period; TLS checked; runbook in `docs/release/relay.md` with no private server details |
| **Entitlement** (ADR-0011 task 3) | SYNC-140 to 153 | valid, expired, revoked and Sandbox Apple transactions; valid, used, revoked and unknown codes; renewal extends; move by key and by credential, with the limit; grace then expiry; only the fields of SYNC-140 are stored (schema test) |
| **S10** Policy and store updates | SYNC-65, 125 to 127, 140, 152, section 9.3, section 11 | privacy policy has a Sync section that matches 9.3 and the retention rules; App Privacy and export-compliance answers redone; network inventory and CSP as in architecture §15.4; the automated "no other host" test allows exactly the hosts listed there |
| **S11** QA | SYNC-116 (end to end), 114, 163 to 166, section 10, ADR-0010 §9 | Playwright with two and three contexts on Chromium and WebKit against the CI relay: pair by pasted code, edit offline on both, reconnect, compare; "use 1" on both gives −2; reset; restore with the recovery code; plan expiry pauses and resumes; all ten offline flows pass with sync on and the network off; the traffic capture contains no product name, barcode or location; the real-device matrix |
| **S12** Final review | all rules; sections 9 and 13 | every rule traced to code and a test; the vectors rerun independently; observed traffic compared with 9.3; every finding fixed or filed |

---

## 13. Owner decisions

The owner approved all six recommendations below on 1 Dec 2026. They are binding.

| # | Question | Recommendation |
|---|---|---|
| 1 | **The exact words of the "cannot be recovered" warning** (SYNC-46). | Approve the text as written, including the sentence "Anyone who has this code can read and change your inventory." |
| 2 | **Recovery code: 24 words, a printable QR, or both?** And may the app ask for two of the words before sync starts? | **Both**, on one sheet, with English words in every language (SYNC-40), and **yes** to the two-word check (SYNC-45): it is the only guard against a code that was never written down. |
| 3 | **Do household and settings merge per field?** | **Settings per field, household as one row** (SYNC-96): two people changing different settings both keep their change, and the "at least one person" rule cannot break. |
| 4 | **A device that already has items joins a household: what is the default?** | **"Use the household's data"** as the default, with an automatic safety copy first; "Add this device's items" as the explicit second choice, with the warning that shared items count twice (SYNC-114). |
| 5 | **A code paid by card can be traced to a mailbox** by the operator, through the payment provider's email and the record needed for refunds (SYNC-152). How long may the checkout keep "payment → code hash"? | **180 days**, then delete it; say so in the privacy policy. Long enough for refunds and card disputes. The App Store label stays "Data Not Linked to You" on the reading that nothing in the app or relay identifies a person; mention this point when confirming the label. |
| 6 | **Two retention rules meet** (ADR-0011: 90 days after a plan ends; ADR-0010: 18 months without use), and a grace period is new. | **7 days of grace, then pause; delete 90 days after the plan's end; keep the 18-month rule only as a backstop** for entitlements that never expire (SYNC-125, SYNC-147). |

Two technical points that are not owner decisions but are reported: the 24-hour **hold** replaces the "clamp" of ADR-0010 D7 (SYNC-92), and S9 depends on a strfry build newer than its last confirmed release (SYNC-121).

---

## 14. Sources

All read on 27 Nov 2026.

| # | Source |
|---|---|
| S1 | NIP-42 "Authentication of clients to relays" (`draft optional`; kind 22242; `relay` and `challenge` tags; `created_at` within about 10 minutes; `auth-required:` and `restricted:` prefixes): https://github.com/nostr-protocol/nips/blob/master/42.md |
| S2 | NIP-98 "HTTP Auth" (`draft optional`; kind 27235; `u`, `method`, `payload` tags; 60-second window; `Authorization: Nostr`): https://github.com/nostr-protocol/nips/blob/master/98.md |
| S3 | NIP-78 "Arbitrary custom app data" (`draft optional`; kind 30078 addressable; relays should require NIP-42 and serve these events only to their authenticated owner): https://github.com/nostr-protocol/nips/blob/master/78.md . NIP-44 for comparison (version 2, Cure53 audit December 2023, ChaCha20 and HMAC-SHA256; not used, ADR-0010 §5.4): https://github.com/nostr-protocol/nips/blob/master/44.md |
| S4 | strfry, write policy plugins (input fields including `authed`; actions `accept`, `reject`, `shadowReject`): https://github.com/hoytech/strfry/blob/master/docs/plugins.md |
| S5 | strfry, default configuration on `master` (`relay.auth.*`, `relay.writePolicy.*`, `events.maxEventSize = 65536`, age limits, logging switches): https://github.com/hoytech/strfry/blob/master/strfry.conf |
| S6 | Report that strfry's "restricted reads" change was merged on 5 Aug 2026 and awaited a tagged release: https://gitea.kosmos.org/kosmos/chef/issues/661 . The strfry releases page showed no releases to this session, so the tagged version is **not verified**. |
| S7 | Chromium, "Intent to Ship: X25519 algorithm of the Web Cryptography API" (desktop, Android and WebView 133): https://groups.google.com/a/chromium.org/g/blink-dev/c/A7lbRONS1lY ; Ed25519 in Chrome 137: https://blog.ipfs.tech/2025-08-ed25519/ |
| S8 | Igalia, "Can I use Secure Curves in the Web Platform?" (WebKit X25519 on by default December 2024; Firefox 130): https://blogs.igalia.com/jfernandez/?p=1913 ; MDN-derived data as shown by caniuse lists Safari 17.0 for X25519 (seen through search only; caniuse.com and developer.mozilla.org were not reachable from this session). The two disagree; the design does not depend on it. |
| S9 | Apple developer forums: the save-password prompt does not appear in WKWebView although autofill works: https://developer.apple.com/forums/thread/705522 , https://developer.apple.com/forums/thread/741089 . Android Credential Manager, passwords: https://developer.android.com/identity/passwords (does not say whether Play Services are needed below Android 14: **not verified**). |
| S10 | npm registry: `@noble/curves` 2.4.0 (MIT), `@scure/bip39` 2.4.0 (MIT), installed and run for the vectors on 27 Nov 2026. |
| S11 | Apple, App Store Server Library (`SignedDataVerifier`; transaction payload fields `originalTransactionId`, `expiresDate`, `revocationDate`): https://github.com/apple/app-store-server-library-node ; Apple, `JWSDecodedHeader` (the `x5c` chain, first certificate holds the signing key): https://developer.apple.com/documentation/appstoreserverapi/jwsdecodedheader |
| S12 | Apple developer forums on verifying the chain against Apple Root CA G3: https://developer.apple.com/forums/thread/693351 , https://developer.apple.com/forums/thread/742525 . Apple's own reference pages render with scripts and could not be read directly; field meanings were taken from the library documentation as quoted by search results. |

**Limits of this work.** Nothing was run on a real iPhone, Android phone or browser other than Node. Not verified, with the task that must check each: `crypto.subtle` under `capacitor://localhost` on iOS 15 (S4); the secure-storage plugin's backup and iCloud behaviour (S4); the iOS and Android password-manager calls (S8); the strfry release that contains restricted reads and its NIP-40 handling (S9); the App Store Server Notification fields (entitlement task). The branches `delete-item` and `import-keep-newer-fields` are not yet in `main`; SYNC-95 and SYNC-107 are written against their commit messages and documentation changes.
