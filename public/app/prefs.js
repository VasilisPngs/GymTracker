const STORAGE_KEY = "gymtracker.detail";
const LEVELS = ["basic", "advanced"];

export const prefsEvents = new EventTarget();

function detect() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (LEVELS.includes(stored)) return stored;
  } catch {}
  return "basic";
}

let current = detect();

export const detailLevel = () => current;
export const detailLevels = () => [...LEVELS];
export const showsAreas = () => current === "advanced";

export function setDetailLevel(next) {
  if (!LEVELS.includes(next) || next === current) return;
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {}
  prefsEvents.dispatchEvent(new CustomEvent("changed"));
}
