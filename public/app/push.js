import { t } from "./i18n.js";
import { report } from "./report.js";

const SERVER_KEY = "BFaQkoqDR38ysm0Pe--IzZrNMWMi6AXppUp7G9Oqj9NxOF2R60OvVqGag84CUkowMYkOB-JkI4vCBDBhdSfJkW0";

let subscription = null;

export const pushSupported = "pushManager" in window && "Notification" in window;

export const pushEnabled = () => Boolean(subscription) && Notification.permission === "granted";

export async function loadPush() {
  if (!pushSupported) return;
  try {
    subscription = await window.pushManager.getSubscription();
  } catch {
    subscription = null;
  }
}

export async function enablePush() {
  subscription = await window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.fromBase64(SERVER_KEY, { alphabet: "base64url" }) });
}

export async function disablePush() {
  const current = subscription;
  subscription = null;
  if (current) await current.unsubscribe();
}

function post(path, body) {
  fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).then(
    (response) => {
      if (!response.ok && response.status !== 401 && response.status !== 403) report("api", `${response.status} ${path}`, "");
    },
    (error) => report("network", `${path} unreachable`, error.message)
  );
}

export function scheduleRest(at, body, navigate) {
  if (!pushEnabled()) return false;
  post("/api/push/schedule", { subscription: subscription.toJSON(), at, title: t("restOver"), body, navigate });
  return true;
}

export function cancelRest() {
  if (subscription) post("/api/push/cancel", { endpoint: subscription.endpoint });
}
