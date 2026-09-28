import { tn } from "./i18n.js";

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

const round = (value) => Math.round(value * 10) / 10;

export const toUnit = (kg) => (kg === null || kg === undefined ? kg : current === "lb" ? round(kg / KG_PER_LB) : kg);
export const fromUnit = (value) => (value === null || value === undefined ? value : current === "lb" ? value * KG_PER_LB : value);
export const weightStep = () => (current === "lb" ? 5 : 2.5);
export const formatWeight = (kg) => `${round(toUnit(kg || 0))} ${current}`;
export const setLabel = (kg, reps) => (kg > 0 ? `${formatWeight(kg)} × ${reps || 0}` : tn(reps || 0, "rep"));
