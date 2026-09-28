const STORAGE_KEY = "gymtracker.unit";
const UNITS = ["kg", "lb"];
const KG_PER_LB = 0.45359237;
const M_PER_MI = 1609.344;
const M_PER_YD = 0.9144;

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
const metresPer = (kind) => (kind === "long" ? (imperial() ? M_PER_MI : 1000) : imperial() ? M_PER_YD : 1);

export const toUnit = (kg) => (kg === null || kg === undefined ? kg : imperial() ? round(kg / KG_PER_LB) : kg);
export const fromUnit = (value) => (value === null || value === undefined ? value : imperial() ? value * KG_PER_LB : value);
export const weightStep = () => (imperial() ? 5 : 2.5);
export const formatWeight = (kg) => `${round(toUnit(kg || 0))} ${current}`;

export const distanceUnit = (kind) => (kind === "long" ? (imperial() ? "mi" : "km") : imperial() ? "yd" : "m");
export const toDistance = (metres, kind) => (metres === null || metres === undefined ? metres : round(metres / metresPer(kind), kind === "long" ? 2 : 0));
export const fromDistance = (value, kind) => (value === null || value === undefined ? value : value * metresPer(kind));
export const distanceStep = (kind) => (kind === "long" ? 0.5 : 5);
export const formatDistance = (metres, kind) => `${toDistance(metres || 0, kind)} ${distanceUnit(kind)}`;
