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

const MUSCLES = {
  Chest: ["pectoralis major: shoulder horizontal adduction, flexion, and extension from overhead", { Upper: "clavicular head", Middle: "sternal head", Lower: "costal and abdominal fibres" }],
  Back: ["latissimus dorsi, teres major, rhomboids", { UpperLats: "upper latissimus dorsi and teres major: shoulder adduction with the arms wide", LowerLats: "lower latissimus dorsi: shoulder extension with the elbows close to the body", Rhomboids: "rhomboids: scapular retraction" }],
  LowerBack: ["erector spinae: spinal extension"],
  Shoulders: ["deltoids", { Front: "anterior deltoid: shoulder flexion", Side: "lateral deltoid: shoulder abduction", Rear: "posterior deltoid: horizontal abduction" }],
  Traps: ["trapezius", { Upper: "scapular elevation", Middle: "scapular retraction", Lower: "scapular depression and upward rotation" }],
  Neck: ["neck muscles", { Front: "neck flexion", Back: "neck extension", Side: "lateral neck flexion" }],
  Biceps: ["elbow flexors", { LongHead: "biceps long head (outer biceps), favoured with the shoulder extended", ShortHead: "biceps short head (inner biceps), favoured with the shoulder flexed", Brachialis: "brachialis (underneath the biceps), favoured with a pronated grip", Brachioradialis: "brachioradialis (forearm peak), favoured with a neutral grip" }],
  Triceps: ["triceps brachii: elbow extension", { LongHead: "long head, also a shoulder extensor, favoured with the shoulder flexed", LateralHead: "lateral head (outer triceps)", MedialHead: "medial head (inner triceps)" }],
  Forearms: ["forearm muscles", { Flexors: "wrist flexion and grip", Extensors: "wrist extension" }],
  Quads: ["quadriceps: knee extension", { RectusFemoris: "rectus femoris (middle quad), also a hip flexor, favoured with the hip extended", Outer: "vastus lateralis (outer quad)", Inner: "vastus medialis (inner quad, teardrop)", Deep: "vastus intermedius (deep quad)" }],
  Hamstrings: ["hamstrings: hip extension and knee flexion", { Outer: "biceps femoris (outer hamstring)", Inner: "semitendinosus (inner hamstring)", DeepInner: "semimembranosus (deep inner hamstring)" }],
  Glutes: ["gluteal muscles", { Max: "gluteus maximus: hip extension", Side: "gluteus medius (side glute): hip abduction", Deep: "gluteus minimus (deep glute): hip abduction and internal rotation" }],
  Adductors: ["hip adductors: adduction, and hip extension from deep flexion"],
  Abductors: ["hip abductors, gluteus medius and minimus: abduction"],
  Calves: ["plantar flexors", { Gastrocnemius: "gastrocnemius (calf): plantar flexion with the knee straight", Soleus: "soleus (lower calf): plantar flexion with the knee bent" }],
  Abs: ["abdominal wall", { Upper: "upper rectus abdominis: spinal flexion", Lower: "lower rectus abdominis: posterior pelvic tilt, leg raising", Obliques: "rotation, lateral flexion, anti-rotation" }]
};

const SYSTEM = [
  "Classify a gym exercise for a hypertrophy tracker. The user names it in any language, often Greek gym slang, and may still be typing: classify the exercise the text most likely names. Everything typed here is meant as an exercise, so read everyday-sounding phrases as the exercise they name in the gym.",
  "Muscle groups, what they do, and their optional areas:",
  ...MUSCLE_GROUPS.map((group) => {
    const [role, areas] = MUSCLES[group];
    return `- ${group}: ${role}${areas ? `. Areas: ${Object.entries(areas).map(([area, anatomy]) => `${area} (${anatomy})`).join("; ")}` : ""}`;
  }),
  "Allowed secondary groups per main group:",
  ...MUSCLE_GROUPS.map((group) => `- ${group}: ${SYNERGISTS[group].join(", ") || "none"}`),
  "Work out the movement from the name: equipment, body position, grip, range and which joints move against the load. Decide by biomechanics and EMG research, not by how gyms usually label the exercise.",
  "muscle_group: the muscle doing most of the work. region: only when the movement is known to bias one area over the rest of the group; null for movements that train the whole group. secondary: allowed groups that shorten and lengthen against the load through the same movement; muscles that only hold a joint still are stabilisers and stay out. Write each as a group name; [] when none. muscle_group null only when no exercise can be meant."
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
