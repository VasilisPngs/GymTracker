import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { RestTimer, encrypt, vapidAuthorization, base64UrlDecode, base64UrlEncode } from "../src/push.js";
import { environment, api } from "./helpers.mjs";

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const ENDPOINT = "https://web.push.apple.com/QGuQyavXutnMH6ixG5yj";

const concat = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

async function device() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { pair, subscription: { endpoint: ENDPOINT, keys: { p256dh: base64UrlEncode(publicKey), auth: base64UrlEncode(auth) } } };
}

async function decrypt(body, { pair, subscription }) {
  const salt = body.slice(0, 16);
  const serverPublic = body.slice(21, 21 + body[20]);
  const userPublic = base64UrlDecode(subscription.keys.p256dh);
  const serverKey = await crypto.subtle.importKey("raw", serverPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: serverKey }, pair.privateKey, 256));
  const ikm = await hkdf(base64UrlDecode(subscription.keys.auth), shared, concat(encoder.encode("WebPush: info\0"), userPublic, serverPublic), 32);
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, body.slice(21 + body[20])));
  assert.equal(plain.at(-1), 2);
  return decoder.decode(plain.slice(0, -1));
}

async function vapidKey() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
}

function alarmState() {
  const data = new Map();
  const state = {
    alarm: null,
    storage: {
      get: async (key) => data.get(key),
      put: async (key, value) => void data.set(key, structuredClone(value)),
      delete: async (key) => data.delete(key),
      setAlarm: async (at) => void (state.alarm = at),
      deleteAlarm: async () => void (state.alarm = null)
    }
  };
  return state;
}

function capture() {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    calls.push({ url: request.url, headers: Object.fromEntries(request.headers), body: await request.bytes() });
    return new Response(null, { status: 201 });
  };
  return calls;
}

test("encrypts exactly like the RFC 8291 example message", async () => {
  const serverPublic = base64UrlDecode("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: base64UrlEncode(serverPublic.slice(1, 33)), y: base64UrlEncode(serverPublic.slice(33)), d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" },
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"]
  );
  const publicKey = await crypto.subtle.importKey("raw", serverPublic, { name: "ECDH", namedCurve: "P-256" }, true, []);
  const message = await encrypt(
    "When I grow up, I want to be a watermelon",
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    "BTBZMqHH6r4Tts7J_aSIgg",
    base64UrlDecode("DGv6ra1nlYgDCS1FRnbzlw"),
    { privateKey, publicKey }
  );
  assert.equal(
    base64UrlEncode(message),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
  );
});

test("signs a VAPID token for the push service origin that verifies with the advertised key", async () => {
  const jwk = JSON.parse(await vapidKey());
  const now = Date.UTC(2026, 9, 9, 12);
  const header = await vapidAuthorization(jwk, ENDPOINT, "https://gymtracker.example", now);
  const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  const [head, claims, signature] = token.split(".");
  assert.deepEqual(JSON.parse(decoder.decode(base64UrlDecode(head))), { typ: "JWT", alg: "ES256" });
  assert.deepEqual(JSON.parse(decoder.decode(base64UrlDecode(claims))), { aud: "https://web.push.apple.com", exp: now / 1000 + 3600, sub: "https://gymtracker.example" });
  const publicKey = await crypto.subtle.importKey("raw", base64UrlDecode(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.equal(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, base64UrlDecode(signature), encoder.encode(`${head}.${claims}`)), true);
});

test("fires the rest timer as a declarative push the device can decrypt", async () => {
  const phone = await device();
  const state = alarmState();
  const alarm = new RestTimer(state, { VAPID_KEY: await vapidKey() });
  const at = Date.now();
  const job = { subscription: phone.subscription, at, title: "Τέλος διαλείμματος", body: "Chest press", navigate: "https://gymtracker.example/exercise/ex-1", subject: "https://gymtracker.example" };
  await alarm.schedule(job);
  assert.equal(state.alarm, at);
  const calls = capture();
  await alarm.alarm();
  assert.equal(calls.length, 1);
  const [sent] = calls;
  assert.equal(sent.url, ENDPOINT);
  assert.equal(sent.headers["content-encoding"], "aes128gcm");
  assert.equal(sent.headers.ttl, "60");
  assert.equal(sent.headers.urgency, "high");
  assert.equal(sent.headers.topic, "rest");
  assert.match(sent.headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.deepEqual(JSON.parse(await decrypt(sent.body, phone)), {
    web_push: 8030,
    notification: { title: "Τέλος διαλείμματος", body: "Chest press", lang: "el", tag: "rest", navigate: "https://gymtracker.example/exercise/ex-1", silent: false }
  });
  const again = capture();
  await alarm.alarm();
  assert.equal(again.length, 0);
});

test("sends nothing for a cancelled rest or an alarm that runs a minute late", async () => {
  const phone = await device();
  const env = { VAPID_KEY: await vapidKey() };
  const cancelled = alarmState();
  const first = new RestTimer(cancelled, env);
  await first.schedule({ subscription: phone.subscription, at: Date.now(), title: "Rest" });
  await first.cancel();
  assert.equal(cancelled.alarm, null);
  const late = new RestTimer(alarmState(), env);
  await late.schedule({ subscription: phone.subscription, at: Date.now() - 61000, title: "Rest" });
  const calls = capture();
  await first.alarm();
  await late.alarm();
  assert.equal(calls.length, 0);
});

test("retries a rest push that times out or meets a push service error, and stops once the push service accepts or refuses it", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const phone = await device();
  const alarm = new RestTimer(alarmState(), { VAPID_KEY: await vapidKey() });
  const answers = [
    () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError")),
    () => new Response("unavailable", { status: 503 }),
    () => new Response(null, { status: 201 }),
    () => new Response("gone", { status: 410 })
  ];
  let sent = 0;
  globalThis.fetch = async () => answers[sent++]();
  await alarm.schedule({ subscription: phone.subscription, at: Date.now(), title: "Rest" });
  await assert.rejects(alarm.alarm());
  await assert.rejects(alarm.alarm());
  await alarm.alarm();
  await alarm.alarm();
  assert.equal(sent, 3);
  await alarm.schedule({ subscription: phone.subscription, at: Date.now(), title: "Rest" });
  await alarm.alarm();
  await alarm.alarm();
  assert.equal(sent, 4);
  assert.deepEqual(
    logged.mock.calls.map(({ arguments: [line] }) => JSON.parse(line).push_failed),
    ["The operation was aborted due to timeout", 503, 410]
  );
});

test("keeps a newer rest timer scheduled while the previous push is still being delivered", async () => {
  const phone = await device();
  const state = alarmState();
  const timer = new RestTimer(state, { VAPID_KEY: await vapidKey() });
  const now = Date.now();
  await timer.schedule({ subscription: phone.subscription, at: now, title: "First", body: "Set 1", navigate: "https://gymtracker.example/", subject: "https://gymtracker.example" });
  let releaseFirst;
  const waitFirst = new Promise((resolve) => (releaseFirst = resolve));
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      await timer.schedule({ subscription: phone.subscription, at: now + 500, title: "Second", body: "Set 2", navigate: "https://gymtracker.example/", subject: "https://gymtracker.example" });
      await waitFirst;
    }
    return new Response(null, { status: 201 });
  };
  const running = timer.alarm();
  releaseFirst();
  await running;
  assert.equal(state.alarm, now + 500);
  const kept = await state.storage.get("job");
  assert.equal(kept.title, "Second");
  await timer.alarm();
  assert.equal(calls, 2);
  assert.equal(await state.storage.get("job"), undefined);
});

function restNamespace() {
  const calls = [];
  return {
    calls,
    getByName: (id) => ({
      schedule: async (job) => void calls.push({ id, method: "schedule", job }),
      cancel: async () => void calls.push({ id, method: "cancel", job: null })
    })
  };
}

test("schedules and cancels rest pushes only for known push endpoints with sane values", async () => {
  const phone = await device();
  const REST = restNamespace();
  const env = environment({ REST });
  const at = Date.now() + 90000;
  const valid = { subscription: phone.subscription, at, title: " Τέλος διαλείμματος ", body: "Row", navigate: "/exercise/ex-1" };
  const fcm = "https://fcm.googleapis.com/fcm/send/abc123";
  const bad = [
    { ...valid, subscription: { ...phone.subscription, endpoint: "https://evil.example/push" } },
    { ...valid, subscription: { ...phone.subscription, endpoint: "http://web.push.apple.com/x" } },
    { ...valid, subscription: { ...phone.subscription, keys: { ...phone.subscription.keys, auth: "AAAA" } } },
    { ...valid, at: Date.now() - 60000 },
    { ...valid, at: Date.now() + 7200000 },
    { ...valid, title: "  " }
  ];
  for (const body of bad) assert.equal((await api(worker, env, "/api/push/schedule", { body })).status, 400);
  assert.equal(REST.calls.length, 0);

  assert.equal((await api(worker, env, "/api/push/schedule", { body: valid })).status, 200);
  assert.equal((await api(worker, env, "/api/push/schedule", { body: { ...valid, subscription: { ...phone.subscription, endpoint: fcm } } })).status, 200);
  assert.equal((await api(worker, env, "/api/push/schedule", { body: { ...valid, navigate: "//evil.example/x" } })).status, 200);
  assert.equal((await api(worker, env, "/api/push/cancel", { body: { endpoint: ENDPOINT } })).status, 200);
  assert.equal((await api(worker, env, "/api/push/cancel", { body: { endpoint: fcm } })).status, 200);
  assert.equal((await api(worker, env, "/api/push/cancel", { body: { endpoint: "https://evil.example/push" } })).status, 400);

  const [scheduled, chromeScheduled, redirected, cancelled, chromeCancelled] = REST.calls;
  assert.equal(scheduled.id, ENDPOINT);
  assert.equal(scheduled.method, "schedule");
  assert.deepEqual(scheduled.job, {
    subscription: phone.subscription,
    at,
    title: "Τέλος διαλείμματος",
    body: "Row",
    navigate: "https://localhost/exercise/ex-1",
    subject: "https://localhost"
  });
  assert.equal(chromeScheduled.id, fcm);
  assert.equal(chromeScheduled.method, "schedule");
  assert.equal(redirected.job.navigate, "https://localhost/");
  assert.deepEqual(cancelled, { id: ENDPOINT, method: "cancel", job: null });
  assert.deepEqual(chromeCancelled, { id: fcm, method: "cancel", job: null });
  assert.equal(REST.calls.length, 5);
});
