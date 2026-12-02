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

export async function disablePush() {
  const current = subscription;
  subscription = null;
  if (current) await current.unsubscribe();
}

async function post(path, body) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      keepalive: true
    });
    if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) return false;
    if (!response.ok) {
      report("api", `${response.status} ${path}`, "");
      return false;
    }
    return true;
  } catch (error) {
    report("network", `${path} unreachable`, error.message);
    return false;
  }
}

export async function scheduleRest(at, body, navigate) {
  await loadPush();
  if (!pushEnabled()) return true;
  return post("/api/push/schedule", { subscription: subscription.toJSON(), at, title: t("restOver"), body, navigate });
}

export async function cancelRest() {
  await loadPush();
  if (!subscription) return true;
  return post("/api/push/cancel", { endpoint: subscription.endpoint });
}
