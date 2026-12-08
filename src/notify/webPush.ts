/**
 * Envío de Web Push (RFC 8030) con cifrado aes128gcm (RFC 8291) y autenticación VAPID (RFC 8292), solo con Web Crypto:
 * funciona igual en la Edge Function (Deno) y en los tests (Node), sin dependencias.
 */

type Bytes = Uint8Array<ArrayBuffer>;

export interface PushSubscriptionKeys {
  endpoint: string;
  /** Clave pública del navegador (P-256 sin comprimir, base64url). */
  p256dh: string;
  /** Secreto de autenticación del navegador (16 bytes, base64url). */
  auth: string;
}

export interface VapidKeys {
  /** Clave pública P-256 sin comprimir (65 bytes, base64url): la misma que usa la app para suscribirse. */
  publicKey: string;
  /** Escalar privado `d` (32 bytes, base64url). */
  privateKey: string;
  /** Contacto del remitente (mailto: o https:). */
  subject: string;
}

const encoder = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(text: string): Bytes {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await subtle().importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle().sign('HMAC', k, data));
}

/** JWK de una clave P-256 a partir de la pública sin comprimir (0x04 ‖ x ‖ y) y, si se da, la privada. */
function p256Jwk(publicRaw: Bytes, d?: string): JsonWebKey {
  return {
    kty: 'EC',
    crv: 'P-256',
    x: base64UrlEncode(publicRaw.slice(1, 33)),
    y: base64UrlEncode(publicRaw.slice(33, 65)),
    ...(d ? { d } : {}),
    ext: true,
  };
}

/** Cifra el contenido para un navegador concreto (RFC 8291, un único registro). */
export async function encryptPayload(payload: string, keys: Pick<PushSubscriptionKeys, 'p256dh' | 'auth'>): Promise<Bytes> {
  const uaPublic = base64UrlDecode(keys.p256dh);
  const authSecret = base64UrlDecode(keys.auth);
  const uaKey = await subtle().importKey('jwk', p256Jwk(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const local = (await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await subtle().exportKey('raw', local.publicKey));
  const ecdhSecret = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const prkKey = await hmac(authSecret, ecdhSecret);
  const ikm = await hmac(prkKey, concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(encoder.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(encoder.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const aesKey = await subtle().importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 = delimitador del último (y único) registro.
  const plaintext = concat(encoder.encode(payload), new Uint8Array([2]));
  const ciphertext = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext));

  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
}

/** Cabecera Authorization VAPID (JWT ES256 para el origen del servicio de push). */
export async function vapidAuthorization(endpoint: string, vapid: VapidKeys, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = { aud: new URL(endpoint).origin, exp: nowSeconds + 12 * 3600, sub: vapid.subject };
  const body = base64UrlEncode(encoder.encode(JSON.stringify(claims)));
  const key = await subtle().importKey('jwk', p256Jwk(base64UrlDecode(vapid.publicKey), vapid.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
  ]);
  // Web Crypto devuelve la firma como r ‖ s, que es justo el formato de JWS.
  const signature = new Uint8Array(await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${header}.${body}`)));
  return `vapid t=${header}.${body}.${base64UrlEncode(signature)}, k=${vapid.publicKey}`;
}

export type PushResult = 'sent' | 'gone' | 'failed';

/**
 * Envía un mensaje a una suscripción. «gone» = el navegador la ha dado de baja (404/410): hay que borrarla.
 */
export async function sendPush(subscription: PushSubscriptionKeys, payload: string, vapid: VapidKeys, ttlSeconds = 3600): Promise<PushResult> {
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'normal',
    },
    body: await encryptPayload(payload, subscription),
  });
  if (response.status === 404 || response.status === 410) return 'gone';
  if (!response.ok) {
    console.error('Push rechazado', response.status, await response.text().catch(() => ''));
    return 'failed';
  }
  return 'sent';
}
