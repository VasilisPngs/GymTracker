const STORAGE_KEY = "gymtracker.unit";
const UNITS = ["kg", "lb"];
const KG_PER_LB = 0.45359237;

export const unitEvents = new EventTarget();

function stored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (UNITS.includes(value)) return value;
  } catch {}
  return "kg";
}

let current = stored();

export const unit = () => current;
export const units = () => [...UNITS];

export function setUnit(next) {
  if (!UNITS.includes(next) || next === current) return;
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {}
  unitEvents.dispatchEvent(new CustomEvent("changed"));
}

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const imperial = () => current === "lb";

export const toUnit = (kg) => (kg === null || kg === undefined ? kg : imperial() ? round(kg / KG_PER_LB) : kg);
export const fromUnit = (value) => (value === null || value === undefined ? value : imperial() ? value * KG_PER_LB : value);
export const weightStep = () => (imperial() ? 5 : 2.5);
