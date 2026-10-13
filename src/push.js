const encoder = new TextEncoder();
const RECORD_SIZE = 4096;
const TOKEN_LIFETIME_S = 3600;
const LATE_MS = 60000;
const PUSH_TIMEOUT_MS = 5000;

export function base64UrlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

export async function encrypt(plaintext, p256dh, auth, salt = crypto.getRandomValues(new Uint8Array(16)), server = null) {
  const pair = server || (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const userPublic = base64UrlDecode(p256dh);
  const userKey = await crypto.subtle.importKey("raw", userPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: userKey }, pair.privateKey, 256));
  const ikm = await hkdf(base64UrlDecode(auth), shared, concat(encoder.encode("WebPush: info\0"), userPublic, serverPublic), 32);
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(encoder.encode(plaintext), new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = serverPublic.length;
  return concat(header, serverPublic, sealed);
}

export async function vapidAuthorization(jwk, endpoint, subject, now = Date.now()) {
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (value) => base64UrlEncode(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_LIFETIME_S, sub: subject })}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(unsigned)));
  const publicKey = concat(new Uint8Array([4]), base64UrlDecode(jwk.x), base64UrlDecode(jwk.y));
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${base64UrlEncode(publicKey)}`;
}

async function sendPush(env, job) {
  const message = JSON.stringify({
    web_push: 8030,
    notification: { title: job.title, body: job.body, lang: job.lang, tag: "rest", navigate: job.navigate, silent: false }
  });
  const { endpoint, keys } = job.subscription;
  return fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: await vapidAuthorization(JSON.parse(env.VAPID_KEY), endpoint, job.subject),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: "60",
      urgency: "high",
      topic: "rest"
    },
    body: await encrypt(message, keys.p256dh, keys.auth),
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS)
  });
}

export class RestTimer {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const storage = this.state.storage;
    if (new URL(request.url).pathname === "/cancel") {
      await storage.deleteAlarm();
      await storage.delete("job");
    } else {
      const job = await request.json();
      await storage.put("job", job);
      await storage.setAlarm(job.at);
    }
    return new Response(null, { status: 204 });
  }

  async alarm() {
    const job = await this.state.storage.get("job");
    await this.state.storage.delete("job");
    if (!job || Date.now() - job.at > LATE_MS) return;
    try {
      const response = await sendPush(this.env, job);
      if (!response.ok) console.error(JSON.stringify({ push_failed: response.status, reason: (await response.text()).slice(0, 200) }));
    } catch (error) {
      console.error(JSON.stringify({ push_failed: String(error && error.message).slice(0, 200) }));
    }
  }
}
