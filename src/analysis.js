const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const HISTORY = 5;
const SUMMARY_MAX = 220;
const NOTE_MAX = 180;
const NUMBER = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2 });
const SIGNED = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

const kg = (set) => set.weight_kg || 0;
const reps = (set) => set.reps || 0;
const heavier = (a, b) => kg(a) - kg(b) || reps(a) - reps(b);
const top = (sets) => sets.reduce((best, set) => (heavier(set, best) > 0 ? set : best));
const label = (set) => (kg(set) > 0 ? `${NUMBER.format(kg(set))}×${reps(set)}` : String(reps(set)));
const load = (sets, weighted) => sets.reduce((sum, set) => sum + (weighted ? kg(set) * reps(set) : reps(set)), 0);

export function review(sets, sessions) {
  const best = top(sets);
  const weighted = kg(best) > 0;
  const recent = sessions.slice(0, HISTORY);
  const seen = [sets, ...recent].flat();
  const counted = seen.filter((set) => reps(set) > 0);
  const ceiling = counted.length ? Math.max(...counted.map(reps)) : 0;
  const weights = [...new Set(seen.map(kg).filter((weight) => weight > 0))].sort((a, b) => a - b);
  const gaps = weights.slice(1).map((weight, index) => weight - weights[index]).filter((gap) => gap > 0.001);
  const step = gaps.length ? Math.min(...gaps) : 2.5;
  const last = recent[0] || null;
  const lastBest = last ? top(last) : null;
  const earlier = sessions.flat();
  const record = earlier.length > 0 && (weighted ? kg(best) > Math.max(...earlier.map(kg)) : reps(best) > Math.max(...earlier.map(reps)));
  const stalled = recent.length >= 2 && recent.slice(0, 2).every((session) => heavier(top(session), best) === 0);
  const before = last ? load(last, weighted) : 0;
  let next = null;
  if (ceiling > 0 && weighted) {
    const heaviest = sets.filter((set) => kg(set) === kg(best) && reps(set) > 0);
    next = heaviest.length && heaviest.every((set) => reps(set) >= ceiling) ? `${NUMBER.format(kg(best) + step)} κιλά` : `${NUMBER.format(kg(best))} κιλά × ${ceiling}`;
  } else if (ceiling > 0) {
    next = `${sets.every((set) => reps(set) >= ceiling) ? ceiling + 1 : ceiling} επαναλήψεις`;
  }
  return {
    today: sets.map(label).join(", "),
    last: last ? last.map(label).join(", ") : null,
    best: label(best),
    lastBest: lastBest ? label(lastBest) : null,
    kgChange: lastBest && weighted ? SIGNED.format(kg(best) - kg(lastBest)) : null,
    repsChange: lastBest && (!weighted || kg(best) === kg(lastBest)) ? SIGNED.format(reps(best) - reps(lastBest)) : null,
    volumeChange: before > 0 ? `${SIGNED.format(Math.round(((load(sets, weighted) - before) / before) * 100))}%` : null,
    record,
    stalled,
    next
  };
}

const PROMPT = `Γράψε σύντομη ανάλυση της προπόνησης για κάποιον που προπονείται για μυϊκή υπερτροφία με προοδευτική υπερφόρτωση. Γράψε σε σωστά, απλά, επίσημα ελληνικά, χωρίς emoji και χωρίς markdown. Χρησιμοποίησε μόνο τα δεδομένα και γράψε τους αριθμούς ακριβώς όπως δίνονται. today και last είναι τα σετ σε κιλά×επαναλήψεις, best και lastBest το καλύτερο σετ τώρα και την προηγούμενη φορά, kgChange και repsChange η διαφορά του καλύτερου σετ, volumeChange η διαφορά του συνολικού όγκου, record σημαίνει νέο ρεκόρ, stalled ότι το καλύτερο σετ έμεινε ίδιο τρεις φορές στη σειρά και next ο στόχος της επόμενης φοράς. Όταν το last είναι null, είναι η πρώτη φορά. Όταν το next είναι null, μη γράψεις στόχο. Παράδειγμα σημείωσης: "Νέο ρεκόρ, +5 κιλά στο καλύτερο σετ και +12% όγκος. Επόμενη φορά: 40 κιλά." Απάντησε μόνο με JSON: {"summary": "μία πρόταση έως 150 χαρακτήρες για όλη την προπόνηση", "notes": ["μία σημείωση για κάθε άσκηση, με την ίδια σειρά, έως 120 χαρακτήρες"]}`;

function reply(result) {
  const message = result?.choices?.[0]?.message ?? {};
  return typeof message.content === "string" ? message.content : typeof result?.response === "string" ? result.response : "";
}

function parse(text, count) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  let value;
  try {
    value = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  const clean = (part, max) => (typeof part === "string" && part.trim() && part.trim().length <= max ? part.trim() : null);
  const summary = clean(value?.summary, SUMMARY_MAX);
  const notes = Array.isArray(value?.notes) && value.notes.length === count ? value.notes.map((note) => clean(note, NOTE_MAX)) : null;
  return summary && notes && notes.every(Boolean) ? { summary, notes } : null;
}

export async function analysis(request, env) {
  const body = (await request.json().catch(() => null)) || {};
  const id = typeof body.id === "string" ? body.id : "";
  const workout = await env.DB.prepare("SELECT id, started_at FROM workouts WHERE id = ?1 AND finished_at IS NOT NULL").bind(id).first();
  if (!workout) return json({ error: "not_found" }, 404);
  const [today, groups, stored] = await Promise.all([
    env.DB.prepare(
      "SELECT we.id AS item, we.exercise_id, e.name, e.muscle_group, ws.weight_kg, ws.reps FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id JOIN workout_sets ws ON ws.workout_exercise_id = we.id WHERE we.workout_id = ?1 AND ws.done_at IS NOT NULL ORDER BY we.position, ws.position"
    )
      .bind(id)
      .all(),
    env.DB.prepare("SELECT value FROM prefs WHERE id = 'groups'").first("value"),
    env.DB.prepare("SELECT facts, summary, notes FROM analyses WHERE workout_id = ?1").bind(id).first()
  ]);
  const items = new Map();
  for (const row of today.results) items.set(row.item, [...(items.get(row.item) || []), row]);
  if (items.size === 0) return json({ error: "not_found" }, 404);
  const exercises = [...new Set(today.results.map((row) => row.exercise_id))];
  const past = await env.DB.prepare(
    `SELECT we.exercise_id, we.workout_id, ws.weight_kg, ws.reps FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id JOIN workout_sets ws ON ws.workout_exercise_id = we.id WHERE we.exercise_id IN (${exercises.map((_, index) => `?${index + 2}`).join(", ")}) AND w.finished_at IS NOT NULL AND w.started_at < ?1 AND ws.done_at IS NOT NULL ORDER BY w.started_at DESC, we.position, ws.position`
  )
    .bind(workout.started_at, ...exercises)
    .all();
  const history = new Map();
  for (const row of past.results) {
    const sessions = history.get(row.exercise_id) || new Map();
    sessions.set(row.workout_id, [...(sessions.get(row.workout_id) || []), row]);
    history.set(row.exercise_id, sessions);
  }
  const names = (groups && JSON.parse(groups).names) || {};
  const facts = [...items].map(([item, sets]) => ({
    item,
    name: names[sets[0].muscle_group] ? `${sets[0].name} (${names[sets[0].muscle_group]})` : sets[0].name,
    ...review(sets, [...(history.get(sets[0].exercise_id) || new Map()).values()])
  }));
  const key = JSON.stringify(facts);
  const answer = (summary, notes) => json({ summary, notes: facts.map((entry, index) => ({ item: entry.item, text: notes[index] })) });
  if (stored && stored.facts === key) return answer(stored.summary, JSON.parse(stored.notes));
  const result = await env.AI.run(MODEL, {
    messages: [{ role: "user", content: `${PROMPT}\n\n${JSON.stringify(facts.map(({ item, ...entry }) => entry))}` }],
    max_completion_tokens: 900,
    temperature: 0.2,
    chat_template_kwargs: { enable_thinking: false }
  });
  const parsed = parse(reply(result), facts.length);
  if (!parsed) {
    console.error(JSON.stringify({ analysis_unusable: reply(result).slice(0, 300) }));
    return json({ error: "unavailable" }, 503);
  }
  await env.DB.prepare(
    "INSERT INTO analyses (workout_id, facts, summary, notes, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(workout_id) DO UPDATE SET facts = excluded.facts, summary = excluded.summary, notes = excluded.notes, created_at = excluded.created_at"
  )
    .bind(id, key, parsed.summary, JSON.stringify(parsed.notes), Date.now())
    .run();
  return answer(parsed.summary, parsed.notes);
}
