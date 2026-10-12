import { el, clear, formatDuration } from "./dom.js";
import { t } from "./i18n.js";
import { scheduleRest, cancelRest } from "./push.js";

let deadline = null;
let ticker = null;
let audioContext = null;
let wakeLock = null;
let wakeRequest = null;
let wakeWanted = false;
let restLabel = "";
let restPath = "/";
let pushed = false;

const STORAGE_KEY = "gymtracker.rest";

function save() {
  try {
    if (deadline === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify({ deadline, label: restLabel, path: restPath, pushed }));
  } catch {}
}

function beep() {
  try {
    if (!audioContext) audioContext = new AudioContext();
    const gain = audioContext.createGain();
    gain.connect(audioContext.destination);
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.22, audioContext.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.55);
    const oscillator = audioContext.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
    oscillator.frequency.setValueAtTime(1320, audioContext.currentTime + 0.16);
    oscillator.connect(gain);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.6);
  } catch {}
}

function warmAudio() {
  try {
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
  } catch {}
}

let value = null;

export const resting = () => deadline !== null;

function build(bar) {
  clear(bar);
  value = el("span", { class: "timer-value num" });
  bar.append(
    value,
    el("button", { class: "btn small ghost", type: "button", text: "−30", onclick: () => adjust(-30) }),
    el("button", { class: "btn small ghost", type: "button", text: "+30", onclick: () => adjust(30) }),
    el("button", { class: "btn small primary", type: "button", text: t("timerSkip"), onclick: stopRest })
  );
}

function paint() {
  const bar = document.getElementById("timer-bar");
  if (!bar) return;
  if (deadline === null) {
    bar.hidden = true;
    clear(bar);
    value = null;
    return;
  }
  const remaining = (deadline - Date.now()) / 1000;
  if (remaining <= 0) {
    if (remaining > -1) beep();
    stopRest();
    return;
  }
  if (!value || !bar.contains(value)) build(bar);
  bar.hidden = false;
  value.textContent = formatDuration(remaining);
}

function adjust(delta) {
  if (deadline === null) return;
  deadline = Math.max(Date.now(), deadline + delta * 1000);
  save();
  paint();
}

export function startRest(seconds, label = "") {
  if (!seconds || seconds <= 0) return;
  restLabel = label;
  restPath = location.pathname;
  warmAudio();
  keepAwake(true);
  deadline = Date.now() + seconds * 1000;
  save();
  clearInterval(ticker);
  ticker = setInterval(paint, 250);
  paint();
}

export function stopRest() {
  deadline = null;
  save();
  clearInterval(ticker);
  ticker = null;
  keepAwake(false);
  paint();
}

async function keepAwake(enabled) {
  wakeWanted = enabled;
  if (!("wakeLock" in navigator)) return;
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
  if (document.visibilityState === "hidden") {
    if (deadline !== null) {
      pushed = scheduleRest(deadline, restLabel, restPath);
      save();
    }
    return;
  }
  if (pushed) cancelRest();
  pushed = false;
  save();
  if (wakeWanted) keepAwake(true);
  paint();
});

function restore() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {}
  if (!saved || !(saved.deadline > Date.now())) return save();
  deadline = saved.deadline;
  restLabel = saved.label || "";
  restPath = saved.path || "/";
  pushed = Boolean(saved.pushed);
  addEventListener(
    "pointerdown",
    () => {
      warmAudio();
      if (!pushed || document.visibilityState !== "visible") return;
      cancelRest();
      pushed = false;
      save();
    },
    { once: true }
  );
  keepAwake(true);
  ticker = setInterval(paint, 250);
  paint();
}

restore();
