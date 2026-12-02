import { el, icon, formatDuration, announce } from "./dom.js";
import { t } from "./i18n.js";
import { scheduleRest, cancelRest } from "./push.js";
import { readLocal, writeLocal } from "./db.js";
import { exercise, updateExercise } from "./store.js";

let deadline = null;
let ticker = null;
let audioContext = null;
let chime = null;
let wakeLock = null;
let wakeRequest = null;
let wakeWanted = false;
let restLabel = "";
let restExercise = null;
let restPath = "/";
let unsent = false;
let line = Promise.resolve();

const STORAGE_KEY = "gymtracker.rest";

function save() {
  writeLocal(
    STORAGE_KEY,
    deadline === null && !unsent ? null : JSON.stringify({ deadline, label: restLabel, exercise: restExercise, path: restPath, unsent })
  );
}

function tell() {
  const at = deadline;
  unsent = true;
  save();
  line = line
    .then(async () => {
      const sent = at === null || at <= Date.now() ? await cancelRest() : await scheduleRest(at, restLabel, restPath);
      if (sent && at === deadline) {
        unsent = false;
        save();
      }
    })
    .catch(() => {});
}

export function warmAudio() {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== "running") audioContext.resume().catch(() => {});
    chime ??= fetch("/sounds/timer.mp3")
      .then((response) => response.arrayBuffer())
      .then((data) => audioContext.decodeAudioData(data))
      .catch(() => (chime = null));
  } catch {}
}

async function beep() {
  warmAudio();
  if (!audioContext || !chime) return;
  try {
    if (audioContext.state !== "running") await audioContext.resume();
    const buffer = await chime;
    if (!buffer) return;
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
    if (left > (fromVisibility ? -1000 : -5000)) {
      beep();
      announce(t("restOver"));
    }
    end();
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
  const next = deadline + delta * 1000;
  const owner = exercise(restExercise);
  const seconds = owner && owner.rest_seconds ? owner.rest_seconds + delta : 0;
  if (seconds > 0) updateExercise(owner.id, { rest_seconds: seconds });
  if (next <= Date.now()) {
    stopRest();
    return;
  }
  deadline = next;
  tell();
  paint();
}

export function startRest(owner) {
  const seconds = owner.rest_seconds;
  if (!seconds || seconds <= 0) return;
  restLabel = owner.name;
  restExercise = owner.id;
  restPath = location.pathname;
  keepAwake(true);
  deadline = Date.now() + seconds * 1000;
  tell();
  paint();
}

function end() {
  deadline = null;
  unsent = false;
  save();
  keepAwake(false);
  paint();
}

export function stopRest() {
  if (deadline === null) return;
  deadline = null;
  tell();
  keepAwake(false);
  paint();
}

async function keepAwake(enabled) {
  wakeWanted = enabled;
  if (enabled && !wakeLock && !wakeRequest && document.visibilityState === "visible") {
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
  if (wakeWanted) keepAwake(true);
  paint(true);
});

addEventListener("online", () => {
  if (unsent) tell();
});

function restore() {
  let saved = null;
  try {
    saved = JSON.parse(readLocal(STORAGE_KEY));
  } catch {}
  if (!saved || typeof saved !== "object") return save();
  if (!(saved.deadline > Date.now())) {
    if (saved.deadline === null && saved.unsent) tell();
    else save();
    return;
  }
  deadline = saved.deadline;
  restLabel = saved.label || "";
  restExercise = saved.exercise || null;
  restPath = saved.path || "/";
  unsent = Boolean(saved.unsent);
  addEventListener("click", warmAudio, { once: true });
  keepAwake(true);
  paint();
  if (unsent) tell();
}

restore();
