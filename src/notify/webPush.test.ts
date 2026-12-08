import { describe, expect, it } from 'vitest';
import { base64UrlDecode, base64UrlEncode, encryptPayload, vapidAuthorization } from './webPush';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
  const k = await subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, data));
}
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** Descifrado del lado del navegador (RFC 8291), para comprobar el cifrado de extremo a extremo. */
async function decrypt(body: Uint8Array<ArrayBuffer>, ua: CryptoKeyPair, authSecret: Uint8Array<ArrayBuffer>) {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);
  const uaPublic = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
  const asKey = await subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const ikm = await hmac(await hmac(authSecret, ecdh), join(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, join(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, join(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ciphertext));
  expect(plain.at(-1)).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe('webPush', () => {
  it('base64url ida y vuelta', () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63, 1]);
    expect(base64UrlDecode(base64UrlEncode(bytes))).toEqual(bytes);
  });

  it('cifra el mensaje para que solo el navegador suscrito lo pueda leer', async () => {
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const keys = { p256dh: base64UrlEncode(new Uint8Array(await subtle.exportKey('raw', ua.publicKey))), auth: base64UrlEncode(auth) };
    const message = JSON.stringify({ title: '💧 ¿Un vasito más?', body: 'Te faltan 3 vasos.' });
    const body = await encryptPayload(message, keys);
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    expect(await decrypt(body, ua, auth)).toBe(message);
  });

  it('firma el JWT VAPID con la clave del servidor y para el origen del servicio de push', async () => {
    const pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await subtle.exportKey('jwk', pair.privateKey);
    const publicKey = base64UrlEncode(new Uint8Array(await subtle.exportKey('raw', pair.publicKey)));
    const header = await vapidAuthorization('https://web.push.apple.com/abc', { publicKey, privateKey: jwk.d!, subject: 'https://tasky.example' }, 1000);

    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(publicKey);
    const [h, c, s] = token.split('.');
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(c)))).toEqual({ aud: 'https://web.push.apple.com', exp: 1000 + 12 * 3600, sub: 'https://tasky.example' });
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, base64UrlDecode(s), enc.encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});
