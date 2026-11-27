// SPDX-License-Identifier: GPL-3.0-only
//
// Known-answer vectors for docs/sync/spec.md (rule SYNC-190).
//
//   cd docs/sync/vectors && npm install && npm run vectors   # rewrites vectors.json
//   npm run check                                            # fails if vectors.json differs
//
// Everything that the app does with WebCrypto is done here with Node's WebCrypto
// (globalThis.crypto.subtle): HKDF-SHA-256, HMAC-SHA-256, SHA-256, AES-256-GCM, ECDH P-256.
// @noble/curves is used for what the app also uses bundled code for (BIP-340 Schnorr signatures on
// secp256k1) and, in this script only, to turn fixed P-256 private scalars into importable keys.
// @scure/bip39 supplies the English BIP-39 word list.
//
// All inputs are fixed, including nonces and the BIP-340 auxiliary randomness, so that the outputs
// are reproducible. A real device uses crypto.getRandomValues for every one of them.

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { schnorr } from '@noble/curves/secp256k1.js';
import { p256 } from '@noble/curves/nist.js';
import { entropyToMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

const subtle = globalThis.crypto.subtle;
const utf8 = (s) => new TextEncoder().encode(s);
const hex = (b) => Buffer.from(b).toString('hex');
const unhex = (s) => new Uint8Array(Buffer.from(s, 'hex'));
const b64 = (b) => Buffer.from(b).toString('base64');
const b64url = (b) => Buffer.from(b).toString('base64url');
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
const u32be = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const readU32be = (b) => ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
const sha256 = async (b) => new Uint8Array(await subtle.digest('SHA-256', b));

/* ---------------------------------------------------------------- primitives (SYNC-20 to SYNC-26) */

const SALT = utf8('myprepstock-sync-v1');

async function hkdf(ikm, salt, info, length) {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

async function hmac(keyBytes, data) {
  const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', key, data));
}

async function aesGcmEncrypt(keyBytes, nonce, aad, plaintext) {
  const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, key, plaintext);
  return new Uint8Array(ct); // ciphertext followed by the 16-byte tag
}

async function aesGcmDecrypt(keyBytes, nonce, aad, ciphertext) {
  const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, key, ciphertext);
  return new Uint8Array(pt);
}

/** A secp256k1 secret key from an HKDF label, with the retry counter of SYNC-22. */
async function deriveSecpKey(ikm, salt, label) {
  const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  for (let counter = 0; counter < 256; counter += 1) {
    const sk = await hkdf(ikm, salt, utf8(`${label}/${counter}`), 32);
    const n = BigInt('0x' + hex(sk));
    if (n !== 0n && n < N) return { sk, counter };
  }
  throw new Error('unreachable');
}

/* ---------------------------------------------------------------- envelope (SYNC-60 to SYNC-66) */

const BUCKETS = [1024, 2048, 4096, 8192, 16384, 32768];

/** uint32be(length) || body || zero padding, up to the smallest bucket that fits (SYNC-63). */
function pad(body) {
  const bucket = BUCKETS.find((b) => b >= body.length + 4);
  if (!bucket) throw new Error('body too large for one envelope');
  const out = new Uint8Array(bucket);
  out.set(u32be(body.length), 0);
  out.set(body, 4);
  return out;
}

function unpad(padded) {
  if (!BUCKETS.includes(padded.length)) throw new Error('bad padded length');
  const len = readU32be(padded);
  if (len > padded.length - 4) throw new Error('bad length prefix');
  for (let i = 4 + len; i < padded.length; i += 1) if (padded[i] !== 0) throw new Error('non-zero padding');
  return padded.slice(4, 4 + len);
}

const AAD_PREFIX = utf8('mps/sync/v1/aad');
const aadFor = (version, type, d) => concat(AAD_PREFIX, new Uint8Array([0, version, type]), utf8(d));

/** version || type || nonce(12) || [extra] || AES-256-GCM(padded body) (SYNC-60). */
async function seal({ key, type, d, nonce, codec, data, extra = new Uint8Array(0) }) {
  const version = 1;
  const body = concat(new Uint8Array([codec]), data);
  const padded = pad(body);
  const ct = await aesGcmEncrypt(key, nonce, aadFor(version, type, d), padded);
  return { envelope: concat(new Uint8Array([version, type]), nonce, extra, ct), paddedLength: padded.length };
}

async function open({ key, d, envelope, extraLength = 0 }) {
  const version = envelope[0];
  const type = envelope[1];
  const nonce = envelope.slice(2, 14);
  const ct = envelope.slice(14 + extraLength);
  const body = unpad(await aesGcmDecrypt(key, nonce, aadFor(version, type, d), ct));
  const codec = body[0];
  const data = codec === 1 ? new Uint8Array(inflateRawSync(body.slice(1))) : body.slice(1);
  return { type, codec, data };
}

/* ---------------------------------------------------------------- Nostr events (SYNC-67, SYNC-120) */

async function nostrEvent({ sk, created_at, kind, tags, content, aux }) {
  const pubkey = hex(schnorr.getPublicKey(sk));
  const serialized = JSON.stringify([0, pubkey, created_at, kind, tags, content]);
  const id = await sha256(utf8(serialized));
  const sig = schnorr.sign(id, sk, aux);
  if (!schnorr.verify(sig, id, unhex(pubkey))) throw new Error('signature does not verify');
  return { serialized, event: { id: hex(id), pubkey, created_at, kind, tags, content, sig: hex(sig) } };
}

/* ---------------------------------------------------------------- base32 (RFC 4648, no padding) */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

/* ---------------------------------------------------------------- P-256 helpers */

async function importP256Private(dHex) {
  const d = unhex(dHex);
  const pub = p256.getPublicKey(d, false); // 0x04 || X || Y
  const jwk = { kty: 'EC', crv: 'P-256', d: b64url(d), x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)) };
  const key = await subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { key, publicRaw: pub };
}

async function ecdh(privateKey, publicRaw) {
  const pub = await subtle.importKey('raw', publicRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256));
}

/* ---------------------------------------------------------------- the vectors */

async function main() {
  const v = {};

  // 1. Key derivation from the household secret (SYNC-21 to SYNC-25).
  const HS = unhex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
  const mailbox = await deriveSecpKey(HS, SALT, 'mps/sync/v1/mailbox-key');
  const contentKey = await hkdf(HS, SALT, utf8('mps/sync/v1/content-key'), 32);
  const addressKey = await hkdf(HS, SALT, utf8('mps/sync/v1/address-key'), 32);
  const fingerprintBytes = await hkdf(HS, SALT, utf8('mps/sync/v1/fingerprint'), 4);
  const fpHex = hex(fingerprintBytes).toUpperCase();
  const mailboxPub = hex(schnorr.getPublicKey(mailbox.sk));
  v.derivation = {
    householdSecret: hex(HS),
    salt: { utf8: 'myprepstock-sync-v1', hex: hex(SALT) },
    mailbox: { info: `mps/sync/v1/mailbox-key/${mailbox.counter}`, secretKey: hex(mailbox.sk), publicKeyXOnly: mailboxPub },
    contentKey: { info: 'mps/sync/v1/content-key', key: hex(contentKey) },
    addressKey: { info: 'mps/sync/v1/address-key', key: hex(addressKey) },
    fingerprint: { info: 'mps/sync/v1/fingerprint', bytes: hex(fingerprintBytes), shown: `${fpHex.slice(0, 4)}-${fpHex.slice(4)}` },
  };

  // 2. Recovery code (SYNC-40 to SYNC-42).
  const words = entropyToMnemonic(HS, wordlist);
  if (hex(mnemonicToEntropy(words, wordlist)) !== hex(HS)) throw new Error('mnemonic round trip');
  const checksumByte = (await sha256(HS))[0];
  const qrCheck = (await sha256(concat(utf8('mps/sync/v1/recovery-check'), new Uint8Array([1]), HS))).slice(0, 4);
  const qrPayload = concat(new Uint8Array([1]), HS, qrCheck);
  v.recoveryCode = {
    householdSecret: hex(HS),
    bip39ChecksumByte: hex(new Uint8Array([checksumByte])),
    words: words.split(' '),
    qr: { check: hex(qrCheck), payload: hex(qrPayload), text: `MPSR1:${base32(qrPayload)}` },
  };

  // 3. Addresses (SYNC-66).
  const deviceA = '0193a5e0-7c1e-7000-8000-00000000000a';
  const deviceB = '0193a5e0-7c1e-7000-8000-00000000000b';
  const HOUSEHOLD = '0193a5e0-7c1e-7000-8000-0000000000aa'; // the household lineage id (SYNC-2)
  const address = async (label) => hex((await hmac(addressKey, utf8(label))).slice(0, 16));
  const labels = [`head/${deviceA}`, `seg/${deviceA}/1`, `ckpt/${deviceA}/1/0`, `rot/${deviceB}`, 'retired'];
  v.addresses = [];
  for (const label of labels) v.addresses.push({ label, d: await address(label) });

  // 4. A segment envelope, uncompressed (SYNC-60 to SYNC-65).
  const segD = await address(`seg/${deviceA}/1`);
  const segment = {
    v: 1, sv: 4, device: deviceA, epoch: 1, seg: 1, rev: 1, closed: false, firstSeq: 1, lastSeq: 1,
    rows: [['stockEvents', {
      id: '0193a5e0-7c1e-7000-8000-0000000000e1', createdAt: '2026-11-27T10:00:00.000Z', updatedAt: '2026-11-27T10:00:00.000Z',
      updatedBy: deviceA, deletedAt: null, groupId: '0193a5e0-7c1e-7000-8000-0000000000f1',
      productId: '0193a5e0-7c1e-7000-8000-0000000000c1', batchId: '0193a5e0-7c1e-7000-8000-0000000000d1',
      type: 'use', quantityDelta: -1, quantityBefore: 12, locationId: 'loc_garage', expiryDate: '2027-11-30',
      filledOn: null, previousFilledOn: null, previousLocationId: null, previousExpiryDate: null,
      previousExpiryPrecision: null, occurredAt: '2026-11-27T10:00:00.000Z',
    }]],
  };
  const segJson = utf8(JSON.stringify(segment));
  const segNonce = unhex('a0a1a2a3a4a5a6a7a8a9aaab');
  const sealed = await seal({ key: contentKey, type: 2, d: segD, nonce: segNonce, codec: 0, data: segJson });
  const reopened = await open({ key: contentKey, d: segD, envelope: sealed.envelope });
  if (hex(reopened.data) !== hex(segJson)) throw new Error('segment round trip');
  v.segmentEnvelope = {
    d: segD, type: 2, codec: 0, nonce: hex(segNonce),
    aad: hex(aadFor(1, 2, segD)),
    json: JSON.stringify(segment),
    bodyLength: segJson.length + 1, paddedLength: sealed.paddedLength, envelopeLength: sealed.envelope.length,
    envelopeSha256: hex(await sha256(sealed.envelope)),
    envelopeFirst48: hex(sealed.envelope.slice(0, 48)),
    tag: hex(sealed.envelope.slice(-16)),
    contentBase64Length: b64(sealed.envelope).length,
    contentBase64: b64(sealed.envelope),
  };

  // 5. Negative cases for the same envelope (SYNC-64): each must fail to open.
  const fails = async (fn) => {
    try {
      await fn();
      return false;
    } catch {
      return true;
    }
  };
  const flipped = sealed.envelope.slice();
  flipped[100] ^= 1;
  const wrongKey = contentKey.slice();
  wrongKey[0] ^= 1;
  const otherD = await address(`seg/${deviceA}/2`);
  v.segmentEnvelope.mustFail = {
    alteredByteAt100: await fails(() => open({ key: contentKey, d: segD, envelope: flipped })),
    wrongKey: await fails(() => open({ key: wrongKey, d: segD, envelope: sealed.envelope })),
    movedToAnotherAddress: await fails(() => open({ key: contentKey, d: otherD, envelope: sealed.envelope })),
  };
  if (Object.values(v.segmentEnvelope.mustFail).some((x) => !x)) throw new Error('a negative case opened');

  // 6. A compressed envelope (codec 1). Decoders must open it; encoders need not reproduce its
  //    bytes, because DEFLATE output depends on the implementation (SYNC-62).
  const headD = await address(`head/${deviceA}`);
  const head = {
    v: 1, sv: 4, household: HOUSEHOLD, device: deviceA, epoch: 1, rev: 7, name: 'Test phone', segFirst: 1, segOpen: 1, segRev: 1,
    ckpt: null, seen: { [deviceB]: { seg: 3, rev: 2 } },
  };
  const headJson = utf8(JSON.stringify(head));
  const headNonce = unhex('b0b1b2b3b4b5b6b7b8b9babb');
  const deflated = new Uint8Array(deflateRawSync(headJson, { level: 9 }));
  const sealedHead = await seal({ key: contentKey, type: 1, d: headD, nonce: headNonce, codec: 1, data: deflated });
  const reopenedHead = await open({ key: contentKey, d: headD, envelope: sealedHead.envelope });
  if (hex(reopenedHead.data) !== hex(headJson)) throw new Error('head round trip');
  v.compressedEnvelope = {
    d: headD, type: 1, codec: 1, nonce: hex(headNonce), json: JSON.stringify(head),
    deflateRaw: hex(deflated), paddedLength: sealedHead.paddedLength,
    contentBase64: b64(sealedHead.envelope),
  };

  // 7. The Nostr event that carries the segment (SYNC-67), signed with the mailbox key.
  const AUX = new Uint8Array(32); // BIP-340 auxiliary randomness, fixed to zero for the vector only
  const ev = await nostrEvent({
    sk: mailbox.sk, created_at: 1795773600, kind: 30078, tags: [['d', segD]], content: b64(sealed.envelope), aux: AUX,
  });
  v.segmentEvent = {
    auxRand: hex(AUX), created_at: 1795773600, kind: 30078, tags: [['d', segD]],
    id: ev.event.id, pubkey: ev.event.pubkey, sig: ev.event.sig,
  };

  // 8. A short event with the whole serialisation shown, and the NIP-42 answer (SYNC-120).
  const small = await nostrEvent({
    sk: mailbox.sk, created_at: 1795773600, kind: 30078, tags: [['d', 'example-empty-address']], content: '', aux: AUX,
  });
  v.emptyEvent = { serialized: small.serialized, event: small.event };
  const auth = await nostrEvent({
    sk: mailbox.sk, created_at: 1795773600, kind: 22242,
    tags: [['relay', 'wss://relay.example.org'], ['challenge', 'c0ffee00c0ffee00c0ffee00c0ffee00']], content: '', aux: AUX,
  });
  v.authEvent = { serialized: auth.serialized, event: auth.event };

  // 9. Pairing (SYNC-50 to SYNC-58).
  const token = unhex('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff');
  const created = 1795773600;
  const newDevice = await importP256Private('11'.repeat(32));
  const linked = await importP256Private('22'.repeat(32));
  const pairNostr = await deriveSecpKey(token, SALT, 'mps/sync/v1/pairing-nostr-key');
  const pairNostrPub = hex(schnorr.getPublicKey(pairNostr.sk));
  const pairD = hex((await sha256(concat(utf8('mps/sync/v1/pairing-address'), token))).slice(0, 16));
  const name = utf8('MacBook, Chrome');
  const relay = utf8('wss://relay.example.org');
  const deviceIdBytes = unhex(deviceB.replaceAll('-', ''));
  const qrBytes = concat(
    new Uint8Array([1]), token, u32be(created), newDevice.publicRaw, deviceIdBytes,
    new Uint8Array([name.length]), name, new Uint8Array([relay.length]), relay,
  );
  const qrText = `MPSP1:${base32(qrBytes)}`;
  const z1 = await ecdh(linked.key, newDevice.publicRaw);
  const z2 = await ecdh(newDevice.key, linked.publicRaw);
  if (hex(z1) !== hex(z2)) throw new Error('ECDH mismatch');
  const transcript = concat(new Uint8Array([0]), newDevice.publicRaw, linked.publicRaw);
  const pairKey = await hkdf(z1, token, concat(utf8('mps/sync/v1/pairing-key'), transcript), 32);
  const sasBytes = await hkdf(z1, token, concat(utf8('mps/sync/v1/pairing-sas'), transcript), 4);
  const sas = String(readU32be(sasBytes) % 1000000).padStart(6, '0');
  const pairBody = { v: 1, hs: b64(HS), epoch: 1, household: HOUSEHOLD, relays: ['wss://relay.example.org'], from: deviceA, device: deviceB };
  const pairJson = utf8(JSON.stringify(pairBody));
  const pairNonce = unhex('c0c1c2c3c4c5c6c7c8c9cacb');
  const sealedPair = await seal({
    key: pairKey, type: 4, d: pairD, nonce: pairNonce, codec: 0, data: pairJson, extra: linked.publicRaw,
  });
  const reopenedPair = await open({ key: pairKey, d: pairD, envelope: sealedPair.envelope, extraLength: 65 });
  if (hex(reopenedPair.data) !== hex(pairJson)) throw new Error('pairing round trip');
  const pairEvent = await nostrEvent({
    sk: mailbox.sk, created_at: created + 30, kind: 30078,
    tags: [['d', pairD], ['p', pairNostrPub], ['expiration', String(created + 630)]],
    content: b64(sealedPair.envelope), aux: AUX,
  });
  v.pairing = {
    token: hex(token), created,
    newDevice: { privateScalar: '11'.repeat(32), publicRaw: hex(newDevice.publicRaw), deviceId: deviceB, name: 'MacBook, Chrome' },
    linkedDeviceEphemeral: { privateScalar: '22'.repeat(32), publicRaw: hex(linked.publicRaw) },
    relay: 'wss://relay.example.org',
    qr: { payload: hex(qrBytes), text: qrText, characters: qrText.length },
    pairingNostrKey: { info: `mps/sync/v1/pairing-nostr-key/${pairNostr.counter}`, secretKey: hex(pairNostr.sk), publicKeyXOnly: pairNostrPub },
    address: pairD,
    ecdhSharedSecret: hex(z1),
    hkdfSalt: hex(token),
    pairingKey: { info: 'utf8("mps/sync/v1/pairing-key") || 0x00 || newDevicePublicRaw || linkedDevicePublicRaw', key: hex(pairKey) },
    sas: { info: 'utf8("mps/sync/v1/pairing-sas") || 0x00 || newDevicePublicRaw || linkedDevicePublicRaw', bytes: hex(sasBytes), code: sas },
    response: {
      nonce: hex(pairNonce), json: JSON.stringify(pairBody), paddedLength: sealedPair.paddedLength,
      contentBase64: b64(sealedPair.envelope),
      event: { id: pairEvent.event.id, tags: pairEvent.event.tags, created_at: pairEvent.event.created_at, sig: pairEvent.event.sig },
    },
  };

  // 10. Entitlement identifiers (SYNC-143, SYNC-144): only these hashes are stored by the relay.
  const code = 'MPS-ABCDE-FGHJK-MNPQR-STVWX-YZ234';
  const normalized = code.replaceAll('-', '').toUpperCase();
  v.entitlement = {
    activationCode: {
      shown: code, normalized, hashInput: `mps/entitlement/v1/code:${normalized}`,
      sha256: hex(await sha256(utf8(`mps/entitlement/v1/code:${normalized}`))),
    },
    apple: {
      originalTransactionId: '2000000123456789', hashInput: 'mps/entitlement/v1/apple:2000000123456789',
      sha256: hex(await sha256(utf8('mps/entitlement/v1/apple:2000000123456789'))),
    },
  };

  const text = JSON.stringify(v, null, 2) + '\n';
  const file = new URL('./vectors.json', import.meta.url);
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== text) {
      console.error('vectors.json is out of date');
      process.exit(1);
    }
    console.log('vectors.json matches');
  } else {
    writeFileSync(file, text);
    console.log('wrote vectors.json');
  }
}

await main();
