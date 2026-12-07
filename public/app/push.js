import { t } from "./i18n.js";
import { report } from "./report.js";

const SERVER_KEY = "BFaQkoqDR38ysm0Pe--IzZrNMWMi6AXppUp7G9Oqj9NxOF2R60OvVqGag84CUkowMYkOB-JkI4vCBDBhdSfJkW0";

let subscription = null;
let loaded = null;

export const pushSupported = ("pushManager" in window || ("PushManager" in window && "serviceWorker" in navigator)) && "Notification" in window;

const manager = async () => window.pushManager || (await navigator.serviceWorker.ready).pushManager;

export const pushEnabled = () => Boolean(subscription) && Notification.permission === "granted";

async function readSubscription() {
  if (!pushSupported) return;
  try {
    subscription = await (await manager()).getSubscription();
  } catch {
    subscription = null;
  }
}

export const loadPush = () => (loaded ??= readSubscription());

export async function enablePush() {
  subscription = await (await manager()).subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.fromBase64(SERVER_KEY, { alphabet: "base64url" }) });
}

const REQUEST_TIMEOUT_MS = 10000;

export async function disablePush(active = false) {
  const current = subscription;
  if (active && current) await post("/api/push/cancel", { endpoint: current.endpoint });
  subscription = null;
  if (current) await current.unsubscribe();
}

async function resubscribe() {
  const current = subscription;
  subscription = null;
  if (current) await current.unsubscribe().catch(() => {});
  if (Notification.permission !== "granted") return false;
  try {
    await enablePush();
    return pushEnabled();
  } catch {
    return false;
  }
}

async function post(path, body) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      keepalive: true,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) return "auth";
    if (response.status === 410) return "gone";
    if (response.status === 400) return "invalid";
    if (!response.ok) {
      report("api", `${response.status} ${path}`, "");
      return "error";
    }
    return "ok";
  } catch (error) {
    report("network", `${path} unreachable`, error.message);
    return "error";
  }
}

export async function scheduleRest(delayMs, body, navigate) {
  await loadPush();
  if (!pushEnabled()) return "ok";
  const send = () => post("/api/push/schedule", { subscription: subscription.toJSON(), delayMs, title: t("restOver"), body, navigate });
  const result = await send();
  if (result !== "gone") return result;
  return (await resubscribe()) ? send() : "gone";
}

export async function cancelRest() {
  await loadPush();
  if (!subscription) return "ok";
  const result = await post("/api/push/cancel", { endpoint: subscription.endpoint });
  return result === "gone" ? "ok" : result;
}

export async function clearRestNotification() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration || !registration.getNotifications) return;
    for (const item of await registration.getNotifications({ tag: "rest" })) item.close();
  } catch {}
}
