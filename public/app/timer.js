import { el, icon } from "./dom.js";
import { formatDuration, snackbar } from "./ui.js";
import { t } from "./i18n.js";
import { pushEnabled, scheduleRest, cancelRest, clearRestNotification } from "./push.js";
import { readLocal, writeLocal, notifyTabs, onTabMessage } from "./storage.js";
import { requestSync } from "./sync.js";

const STORAGE_KEY = "gymtracker.rest";
const MAX_REST_S = 3600;
const MAX_REST_MS = MAX_REST_S * 1000;
const RETRY_BASE_MS = 4000;
const CANCEL_WINDOW_MS = 60000;

let deadline = null;
let ticker = null;
let retryTimer = null;
let retryCount = 0;
let warned = false;
let audioContext = null;
let chime = null;
let wakeLock = null;
let wakeRequest = null;
let wakeWanted = false;
let restLabel = "";
let restExercise = null;
let restSet = null;
let restPath = "/";
let cancelBefore = 0;
let unsent = false;
let inFlight = null;
let line = Promise.resolve();

function readSaved() {
  try {
    const saved = JSON.parse(readLocal(STORAGE_KEY));
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
}

function save(broadcast = true) {
  const empty = deadline === null && (!unsent || cancelBefore <= Date.now() - CANCEL_WINDOW_MS);
  writeLocal(
    STORAGE_KEY,
    empty
      ? null
      : JSON.stringify({
          deadline,
          label: restLabel,
          exercise: restExercise,
          set: restSet,
          path: restPath,
          cancelBefore,
          unsent
        })
  );
  if (broadcast) notifyTabs("rest");
}

function scheduleRetry() {
  if (retryTimer || !unsent || document.visibilityState !== "visible") return;
  if (deadline !== null && deadline <= Date.now()) return;
  if (deadline === null && cancelBefore <= Date.now() - CANCEL_WINDOW_MS) return;
  const delay = RETRY_BASE_MS * 2 ** Math.min(retryCount, 2);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (unsent) tell();
  }, delay);
}

function tell() {
  clearTimeout(retryTimer);
  retryTimer = null;
  const at = deadline;
  const cancel = at === null || at <= Date.now();
  if (cancel && cancelBefore <= Date.now() - CANCEL_WINDOW_MS) {
    unsent = false;
    cancelBefore = 0;
    save();
    return;
  }
  if (inFlight && inFlight.at === at && inFlight.cancel === cancel) return;
  unsent = true;
  save();
  const job = { at, cancel };
  inFlight = job;
  line = line
    .then(async () => {
      if (!unsent || at !== deadline) return;
      const result = cancel
        ? await cancelRest()
        : await scheduleRest(Math.min(MAX_REST_MS, Math.max(0, at - Date.now())), restLabel, restPath);
      if (!unsent || at !== deadline) return;
      if (result === "ok" || result === "invalid") {
        unsent = false;
        cancelBefore = 0;
        retryCount = 0;
        warned = false;
        save();
        return;
      }
      if (result === "gone") {
        unsent = false;
        cancelBefore = 0;
        retryCount = 0;
        save();
        if (!cancel) snackbar(t("notificationsExpired"));
        return;
      }
      if (result === "auth") {
        requestSync();
        return;
      }
      retryCount += 1;
      if (!cancel && !warned && (!navigator.onLine || retryCount >= 2)) {
        warned = true;
        snackbar(t("restAlertFailed"));
      }
      scheduleRetry();
    })
    .catch(() => {})
    .finally(() => {
      if (inFlight === job) inFlight = null;
    });
}

export function warmAudio() {
  try {
    if ("audioSession" in navigator && navigator.audioSession.type !== "transient") navigator.audioSession.type = "transient";
    if (audioContext && audioContext.state === "closed") {
      audioContext = null;
      chime = null;
    }
    audioContext ??= new AudioContext();
    if (audioContext.state !== "running") audioContext.resume().catch(() => {});
    chime ??= fetch("/sounds/timer.mp3")
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.arrayBuffer();
      })
      .then((data) => audioContext.decodeAudioData(data))
      .catch(() => (chime = null));
  } catch {}
}

async function beep() {
  warmAudio();
  if (!audioContext || !chime) return;
  try {
    if (audioContext.state !== "running") {
      await Promise.race([audioContext.resume(), new Promise((resolve) => setTimeout(resolve, 1000))]);
    }
    const buffer = await chime;
    if (!buffer || audioContext.state !== "running") return;
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.start();
  } catch {}
}

let value = null;

export const resting = () => deadline !== null;

function build(bar) {
  value = el("span", { class: "timer-value num" });
  bar.ariaLabel = t("rest");
  bar.replaceChildren(
    icon("timer"),
    value,
    el("button", { class: "btn text", type: "button", text: "−30", ariaLabel: t("restLess"), onclick: () => adjust(-30) }),
    el("button", { class: "btn text", type: "button", text: "+30", ariaLabel: t("restMore"), onclick: () => adjust(30) }),
    el("button", { class: "btn", type: "button", text: t("timerSkip"), onclick: stopRest })
  );
}

function paint(fromVisibility = false) {
  clearTimeout(ticker);
  const bar = document.getElementById("timer-bar");
  if (deadline === null) {
    bar.hidden = true;
    bar.replaceChildren();
    value = null;
    return;
  }
  const left = deadline - Date.now();
  if (left <= 0) {
    const saved = readSaved();
    const first = Boolean(saved && saved.deadline === deadline);
    end();
    if (first && left > (fromVisibility ? -1000 : -5000)) {
      if (!fromVisibility || !pushEnabled()) beep();
      snackbar(t("restOver"));
    }
    return;
  }
  if (!value || !bar.contains(value)) build(bar);
  bar.hidden = false;
  value.textContent = formatDuration(Math.ceil(left / 1000));
  ticker = setTimeout(paint, left % 1000 || 1000);
}

function adjust(delta) {
  if (deadline === null) return;
  warmAudio();
  const now = Date.now();
  const next = Math.min(deadline + delta * 1000, now + MAX_REST_MS);
  if (next <= now) {
    stopRest();
    return;
  }
  deadline = next;
  retryCount = 0;
  warned = false;
  tell();
  paint();
}

function runRest(target, label, exerciseId, setId, path) {
  restLabel = label;
  restExercise = exerciseId;
  restSet = setId;
  restPath = path;
  cancelBefore = 0;
  retryCount = 0;
  warned = false;
  clearRestNotification();
  keepAwake(true);
  deadline = target;
  tell();
  paint();
}

export function startRest(owner, setId = null) {
  const seconds = owner.rest_seconds;
  if (!seconds || seconds <= 0) return;
  runRest(Date.now() + Math.min(seconds, MAX_REST_S) * 1000, owner.name, owner.id, setId, location.pathname);
}

export function restoreRest(saved) {
  if (!saved || deadline !== null || !(saved.deadline > Date.now())) return;
  runRest(saved.deadline, saved.label, saved.exercise, saved.set, saved.path);
}

function end() {
  clearTimeout(retryTimer);
  retryTimer = null;
  deadline = null;
  restExercise = null;
  restSet = null;
  cancelBefore = 0;
  retryCount = 0;
  warned = false;
  unsent = false;
  save();
  keepAwake(false);
  paint();
}

export function stopRest() {
  if (deadline === null) return;
  cancelBefore = deadline;
  deadline = null;
  restExercise = null;
  restSet = null;
  retryCount = 0;
  warned = false;
  tell();
  keepAwake(false);
  paint();
}

export function stopRestForSet(setId) {
  if (deadline === null || restSet !== setId) return null;
  const saved = { deadline, label: restLabel, exercise: restExercise, set: restSet, path: restPath };
  stopRest();
  return saved;
}

export function stopRestForExercise(exerciseId) {
  if (deadline !== null && restExercise === exerciseId) stopRest();
}

export function syncRestPush() {
  if (deadline !== null && deadline > Date.now()) {
    retryCount = 0;
    warned = false;
    tell();
  }
}

async function keepAwake(enabled) {
  wakeWanted = enabled;
  if (enabled && !wakeLock && !wakeRequest && navigator.wakeLock?.request && document.visibilityState === "visible") {
    wakeRequest = navigator.wakeLock
      .request("screen")
      .then((sentinel) => {
        wakeLock = sentinel;
        sentinel.addEventListener("release", () => {
          if (wakeLock === sentinel) wakeLock = null;
        });
      })
      .catch(() => {})
      .finally(() => {
        wakeRequest = null;
      });
    await wakeRequest;
    if (!wakeWanted) return keepAwake(false);
  }
  if (!enabled && wakeLock) {
    try {
      await wakeLock.release();
    } catch {}
    wakeLock = null;
  }
}

function syncFromStorage() {
  const saved = readSaved();
  if (!saved || !(saved.deadline > Date.now())) {
    clearTimeout(retryTimer);
    retryTimer = null;
    deadline = null;
    restLabel = "";
    restExercise = null;
    restSet = null;
    cancelBefore = 0;
    unsent = false;
    keepAwake(false);
    paint();
    return;
  }
  deadline = saved.deadline;
  restLabel = saved.label || "";
  restExercise = saved.exercise || null;
  restSet = saved.set || null;
  restPath = saved.path || "/";
  cancelBefore = 0;
  unsent = Boolean(saved.unsent);
  keepAwake(true);
  paint();
}

onTabMessage((kind) => {
  if (kind === "rest") syncFromStorage();
});

document.addEventListener(
  "pointerdown",
  () => {
    if (deadline !== null) warmAudio();
  },
  true
);

document.addEventListener("visibilitychange", () => {
  if (unsent) tell();
  if (document.visibilityState === "hidden") return;
  clearRestNotification();
  if (deadline !== null) warmAudio();
  if (wakeWanted) keepAwake(true);
  paint(true);
});

addEventListener("online", () => {
  if (unsent) {
    retryCount = 0;
    tell();
  }
});

function restore() {
  if (document.visibilityState === "visible") clearRestNotification();
  const saved = readSaved();
  if (!saved) return save(false);
  if (!(saved.deadline > Date.now())) {
    if (saved.deadline === null && saved.unsent && (saved.cancelBefore || 0) > Date.now() - CANCEL_WINDOW_MS) {
      cancelBefore = saved.cancelBefore;
      tell();
    } else {
      save(false);
    }
    return;
  }
  deadline = saved.deadline;
  restLabel = saved.label || "";
  restExercise = saved.exercise || null;
  restSet = saved.set || null;
  restPath = saved.path || "/";
  unsent = Boolean(saved.unsent);
  addEventListener("click", warmAudio, { once: true });
  keepAwake(true);
  paint();
  if (unsent) tell();
}

restore();
