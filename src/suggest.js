import { MUSCLE_GROUPS, SYNERGISTS, regionOf, secondaryOf } from "../public/app/muscles.js";

const API = "https://generativelanguage.googleapis.com/v1beta";
const FALLBACK_MODEL = "gemini-flash-lite-latest";
const STABLE_MODEL = /^models\/(gemini-(\d+(?:\.\d+)*)-flash-lite)$/;
const MODEL_TTL_MS = 6 * 3600000;
const MODEL_RETRY_MS = 600000;
const TIMEOUT_MS = 8000;
const WINDOW_MS = 60000;
const WINDOW_LIMIT = 12;
const DEFAULT_PAUSE_MS = 60000;

const AREAS = {
  Chest: { Upper: "incline pressing and flyes", Middle: "flat pressing and flyes", Lower: "decline pressing, dips" },
  Back: { Width: "lats: pulldowns, pull-ups, straight-arm pulldowns", Thickness: "mid back: rows" },
  Shoulders: { Front: "front delts: overhead and front raises", Side: "side delts: lateral raises, upright rows", Rear: "rear delts: reverse flyes, face pulls" },
  Traps: { Upper: "shrugs", Middle: "rows with retraction, face pulls", Lower: "Y-raises, prone raises" },
  Neck: { Front: "neck flexion", Back: "neck extension", Side: "lateral neck flexion" },
  Biceps: { LongHead: "incline and drag curls", ShortHead: "preacher and spider curls", Brachialis: "hammer and reverse curls" },
  Triceps: { LongHead: "overhead extensions", LateralHead: "pushdowns", MedialHead: "reverse-grip pushdowns" },
  Forearms: { Flexors: "wrist curls", Extensors: "reverse wrist curls", Brachioradialis: "reverse curls" },
  Quads: { RectusFemoris: "leg extensions, sissy squats", Outer: "narrow-stance or feet-low leg work", Inner: "teardrop: deep knee flexion, terminal extension" },
  Hamstrings: { Upper: "hip hinges: Romanian deadlifts, good mornings", Lower: "leg curls" },
  Glutes: { Upper: "hip abduction", Lower: "hip extension: hip thrusts, squats, lunges" },
  Calves: { Gastrocnemius: "straight-knee calf raises", Soleus: "bent-knee, seated calf raises" },
  Abs: { Upper: "crunches", Lower: "leg raises, reverse crunches", Obliques: "twists, side bends, woodchops" }
};

const SYSTEM = [
  "Classify a gym exercise, named by the user in any language (often Greek gym slang), for a hypertrophy tracker.",
  "Muscle groups and their optional areas:",
  ...MUSCLE_GROUPS.map((group) => {
    const areas = AREAS[group];
    return areas ? `- ${group}: ${Object.entries(areas).map(([area, hint]) => `${area} (${hint})`).join("; ")}` : `- ${group}`;
  }),
  "Allowed secondary groups per main group (synergists that help move the load, never stabilisers):",
  ...MUSCLE_GROUPS.map((group) => `- ${group}: ${SYNERGISTS[group].join(", ") || "none"}`),
  "Rules: muscle_group is the prime mover. region only when the exercise clearly emphasises one area of that group, else null. secondary lists only allowed groups that genuinely assist, each either Group or Group.Area when the assisting area is clear; use [] when none. If the text is not a recognisable exercise, return muscle_group null.",
  "Pullovers: lying on a bench with a dumbbell or barbell is Chest with Back.Width and Triceps.LongHead as secondary; on a cable or machine, like straight-arm pulldowns, it is Back.Width with Triceps.LongHead as secondary."
].join("\n");

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    muscle_group: { type: "STRING", enum: MUSCLE_GROUPS, nullable: true },
    region: { type: "STRING", nullable: true },
    secondary: { type: "ARRAY", items: { type: "STRING" } }
  },
  required: ["muscle_group", "region", "secondary"]
};

let model = null;
let modelAt = 0;
let modelLookup = null;
let pausedUntil = 0;
let windowStart = 0;
let windowCount = 0;

function newer(a, b) {
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

async function discover(key) {
  let best = null;
  let bestVersion = null;
  let page = "";
  for (let round = 0; round < 5; round += 1) {
    const response = await fetch(`${API}/models?pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`gemini_models_http_${response.status}`);
    const body = await response.json();
    for (const entry of body.models || []) {
      const match = STABLE_MODEL.exec(entry.name || "");
      if (!match || !(entry.supportedGenerationMethods || []).includes("generateContent")) continue;
      const version = match[2].split(".").map(Number);
      if (!best || newer(version, bestVersion)) {
        best = match[1];
        bestVersion = version;
      }
    }
    page = body.nextPageToken || "";
    if (!page) break;
  }
  return best;
}

function currentModel(key) {
  if (model && Date.now() - modelAt < MODEL_TTL_MS) return Promise.resolve(model);
  modelLookup ??= discover(key)
    .catch(() => null)
    .then((found) => {
      model = found || model || FALLBACK_MODEL;
      modelAt = found ? Date.now() : Date.now() - MODEL_TTL_MS + MODEL_RETRY_MS;
      return model;
    })
    .finally(() => {
      modelLookup = null;
    });
  return modelLookup;
}

function admit() {
  const now = Date.now();
  if (now < pausedUntil) return false;
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  return windowCount <= WINDOW_LIMIT;
}

function pauseFrom(body) {
  const delay = ((body && body.error && body.error.details) || []).map((detail) => detail.retryDelay).find(Boolean);
  const seconds = Number.parseFloat(delay);
  pausedUntil = Date.now() + (Number.isFinite(seconds) ? seconds * 1000 : DEFAULT_PAUSE_MS);
}

function tidy(raw) {
  if (!raw || !MUSCLE_GROUPS.includes(raw.muscle_group)) return null;
  const exercise = {
    muscle_group: raw.muscle_group,
    region: raw.region,
    secondary: Array.isArray(raw.secondary) ? raw.secondary.filter((item) => typeof item === "string").join(",") : null
  };
  return { muscle_group: exercise.muscle_group, region: regionOf(exercise), secondary: secondaryOf(exercise).join(",") || null };
}

export async function classify(key, name) {
  if (!admit()) return null;
  const id = await currentModel(key);
  const response = await fetch(`${API}/models/${id}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: name }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 120,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: "minimal" }
      }
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (response.status === 429) {
    pauseFrom(await response.json().catch(() => null));
    return null;
  }
  if (response.status === 404) modelAt = 0;
  if (!response.ok) throw new Error(`gemini_${id}_http_${response.status}`);
  const body = await response.json();
  const parts = (body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts) || [];
  const text = parts.filter((part) => !part.thought).map((part) => part.text || "").join("");
  return { model: id, muscle: tidy(JSON.parse(text)) };
}
