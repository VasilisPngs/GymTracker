import { MUSCLE_GROUPS, MUSCLE_REGIONS, byId, programExercises, secondaryOf } from "./store.js";

const VERSION = 1;
const MAX_PROGRAMS = 20;
const MAX_EXERCISES = 40;
const MAX_NAME = 120;
const MAX_NOTES = 500;

async function transform(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const count = (value, max) => (Number.isInteger(value) && value > 0 ? Math.min(value, max) : null);

function compact(program) {
  const exercises = [];
  for (const item of programExercises(program.id)) {
    const exercise = byId("exercises", item.exercise_id);
    const entry = { n: exercise.name, g: exercise.muscle_group };
    if (exercise.region) entry.r = exercise.region;
    const secondary = secondaryOf(exercise).join(",");
    if (secondary) entry.s = secondary;
    if (item.target_sets) entry.ts = item.target_sets;
    if (item.target_reps) entry.tr = item.target_reps;
    if (item.rest_seconds) entry.rs = item.rest_seconds;
    if (item.notes) entry.no = item.notes;
    exercises.push(entry);
  }
  return { t: program.title, e: exercises };
}

export async function encodePrograms(programs) {
  const json = JSON.stringify({ v: VERSION, p: programs.map(compact) });
  const packed = await transform(new TextEncoder().encode(json), new CompressionStream("deflate-raw"));
  return packed.toBase64({ alphabet: "base64url", omitPadding: true });
}

function sanitize(data) {
  if (!data || data.v !== VERSION || !Array.isArray(data.p)) return null;
  const programs = [];
  for (const raw of data.p.slice(0, MAX_PROGRAMS)) {
    const title = text(raw && raw.t, MAX_NAME);
    const exercises = [];
    for (const item of Array.isArray(raw && raw.e) ? raw.e.slice(0, MAX_EXERCISES) : []) {
      const name = text(item && item.n, MAX_NAME);
      const group = item && item.g;
      if (!name || !MUSCLE_GROUPS.includes(group)) continue;
      const region = (MUSCLE_REGIONS[group] || []).includes(item.r) ? item.r : null;
      const secondary = secondaryOf({ muscle_group: group, secondary: text(item.s, 400) }).join(",") || null;
      exercises.push({
        name,
        muscle_group: group,
        region,
        secondary,
        target_sets: count(item.ts, 20),
        target_reps: count(item.tr, 100),
        rest_seconds: count(item.rs, 900),
        notes: text(item.no, MAX_NOTES) || null
      });
    }
    if (title) programs.push({ title, exercises });
  }
  return programs.length > 0 ? programs : null;
}

export async function decodePrograms(fragment) {
  try {
    const packed = Uint8Array.fromBase64(fragment, { alphabet: "base64url" });
    const json = new TextDecoder().decode(await transform(packed, new DecompressionStream("deflate-raw")));
    return sanitize(JSON.parse(json));
  } catch {
    return null;
  }
}

export async function shareLink(programs) {
  const url = `${location.origin}/share#${await encodePrograms(programs)}`;
  const title = programs.length === 1 ? programs[0].title : "GymTracker";
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (error) {
      if (error && error.name === "AbortError") return "cancelled";
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
