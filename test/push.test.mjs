import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { encrypt, vapidAuthorization, base64UrlDecode, base64UrlEncode } from "../src/push.js";
import { environment, api } from "./helpers.mjs";

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const ENDPOINT = "https://web.push.apple.com/QGuQyavXutnMH6ixG5yj";

async function vapidKey() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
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

test("rejects unknown push endpoints on schedule and cancel", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const keys = { p256dh: base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))), auth: base64UrlEncode(crypto.getRandomValues(new Uint8Array(16))) };
  const calls = [];
  const env = environment({ REST: { getByName: () => ({ schedule: async () => calls.push("schedule"), cancel: async () => calls.push("cancel") }) } });
  const at = Date.now() + 90000;
  for (const endpoint of ["https://evil.example/push", "http://web.push.apple.com/x"]) {
    assert.equal((await api(worker, env, "/api/push/schedule", { body: { subscription: { endpoint, keys }, at, title: "Rest" } })).status, 400);
    assert.equal((await api(worker, env, "/api/push/cancel", { body: { endpoint } })).status, 400);
  }
  assert.equal(calls.length, 0);
});
