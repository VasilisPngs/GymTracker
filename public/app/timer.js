import { el, icon, formatDuration, announce } from "./dom.js";
import { t } from "./i18n.js";
import { scheduleRest, cancelRest } from "./push.js";
import { readLocal, writeLocal } from "./db.js";
import { exercise, updateExercise } from "./store.js";

let deadline = null;
let ticker = null;
let audioContext = null;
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
  writeLocal(STORAGE_KEY, deadline === null ? null : JSON.stringify({ deadline, label: restLabel, exercise: restExercise, path: restPath, unsent }));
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
  } catch {}
}

function chirp(at) {
  const gain = audioContext.createGain();
  gain.connect(audioContext.destination);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.8, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.38);
  const oscillator = audioContext.createOscillator();
  oscillator.frequency.setValueAtTime(880, at);
  oscillator.frequency.setValueAtTime(1320, at + 0.12);
  oscillator.connect(gain);
  oscillator.start(at);
  oscillator.stop(at + 0.4);
}

function beep() {
  try {
    warmAudio();
    const now = audioContext.currentTime;
    for (const offset of [0, 0.5, 1]) chirp(now + offset);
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

function paint() {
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
    if (left > -1000) {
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
  deadline = Math.max(Date.now(), deadline + delta * 1000);
  const owner = exercise(restExercise);
  const seconds = owner && owner.rest_seconds ? owner.rest_seconds + delta : 0;
  if (seconds > 0) updateExercise(owner.id, { rest_seconds: seconds });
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

document.addEventListener("visibilitychange", () => {
  if (unsent) tell();
  if (document.visibilityState === "hidden") return;
  if (wakeWanted) keepAwake(true);
  paint();
});

addEventListener("online", () => {
  if (unsent) tell();
});

function restore() {
  const saved = JSON.parse(readLocal(STORAGE_KEY));
  if (!saved || !(saved.deadline > Date.now())) return save();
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
