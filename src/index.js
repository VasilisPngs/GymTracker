import { checkAccess } from "./access.js";
import { base64UrlDecode } from "./push.js";

export { RestTimer } from "./push.js";

const MAX_BOUND_PARAMS = 90;
const PULL_LIMIT = 400;
const MAX_MUTATIONS = 200;

const text = (v) => (v === undefined || v === null ? null : String(v));
const int = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};
const real = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const SCHEMA = {
  exercises: {
    id: { cast: text, required: true },
    name: { cast: text, required: true },
    muscle_group: { cast: text, required: true },
    settings: { cast: text },
    notes: { cast: text },
    rest_seconds: { cast: int },
    position: { cast: int, required: true },
    created_at: { cast: int, required: true }
  },
  exercise_sets: {
    id: { cast: text, required: true },
    exercise_id: { cast: text, required: true },
    position: { cast: int, required: true },
    weight_kg: { cast: real },
    reps: { cast: int },
    created_at: { cast: int, required: true }
  },
  prefs: {
    id: { cast: text, required: true },
    value: { cast: text, required: true }
  },
  programs: {
    id: { cast: text, required: true },
    title: { cast: text, required: true },
    position: { cast: int, required: true },
    created_at: { cast: int, required: true }
  },
  program_exercises: {
    id: { cast: text, required: true },
    program_id: { cast: text, required: true },
    exercise_id: { cast: text, required: true },
    position: { cast: int, required: true },
    created_at: { cast: int, required: true }
  },
  workouts: {
    id: { cast: text, required: true },
    program_id: { cast: text },
    title: { cast: text },
    started_at: { cast: int, required: true },
    finished_at: { cast: int },
    created_at: { cast: int, required: true }
  },
  workout_exercises: {
    id: { cast: text, required: true },
    workout_id: { cast: text, required: true },
    exercise_id: { cast: text, required: true },
    position: { cast: int, required: true },
    created_at: { cast: int, required: true }
  },
  workout_sets: {
    id: { cast: text, required: true },
    workout_exercise_id: { cast: text, required: true },
    position: { cast: int, required: true },
    weight_kg: { cast: real },
    reps: { cast: int },
    done_at: { cast: int },
    created_at: { cast: int, required: true }
  }
};

const ORPHANS = [
  ["exercise_sets", "DELETE FROM exercise_sets WHERE id IN (SELECT id FROM exercise_sets WHERE exercise_id NOT IN (SELECT id FROM exercises)) RETURNING id"],
  ["program_exercises", "DELETE FROM program_exercises WHERE id IN (SELECT id FROM program_exercises WHERE program_id NOT IN (SELECT id FROM programs) UNION ALL SELECT id FROM program_exercises WHERE exercise_id NOT IN (SELECT id FROM exercises)) RETURNING id"],
  ["workout_exercises", "DELETE FROM workout_exercises WHERE id IN (SELECT id FROM workout_exercises WHERE workout_id NOT IN (SELECT id FROM workouts) UNION ALL SELECT id FROM workout_exercises WHERE exercise_id NOT IN (SELECT id FROM exercises)) RETURNING id"],
  ["workout_sets", "DELETE FROM workout_sets WHERE id IN (SELECT id FROM workout_sets WHERE workout_exercise_id NOT IN (SELECT id FROM workout_exercises)) RETURNING id"]
];

const TABLES = Object.keys(SCHEMA);

const API_HEADERS = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  vary: "sec-fetch-dest, sec-fetch-mode, sec-fetch-site",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY"
};

const json = (body, status = 200) => Response.json(body, { status, headers: API_HEADERS });

function normalizeRow(table, input) {
  const columns = SCHEMA[table];
  const row = {};
  for (const [column, spec] of Object.entries(columns)) {
    const value = spec.cast(input[column]);
    if (value === null && spec.required) {
      throw new Error(`missing ${table}.${column}`);
    }
    row[column] = value;
  }
  row.updated_at = Math.max(0, int(input.updated_at) ?? 0);
  return row;
}

function buildUpserts(table, rows) {
  const columns = [...Object.keys(SCHEMA[table]), "updated_at"];
  const perStatement = Math.max(1, Math.floor(MAX_BOUND_PARAMS / columns.length));
  const assignments = columns
    .filter((c) => c !== "id")
    .map((c) => `${c}=excluded.${c}`)
    .concat("rev=excluded.rev")
    .join(", ");
  const statements = [];
  for (let i = 0; i < rows.length; i += perStatement) {
    const chunk = rows.slice(i, i + perStatement);
    const placeholders = chunk.map(() => `(${columns.map(() => "?").join(", ")}, (SELECT value FROM sync_rev WHERE id = 1))`).join(", ");
    const params = [];
    for (const row of chunk) for (const column of columns) params.push(row[column]);
    statements.push({
      sql: `INSERT INTO ${table} (${columns.join(", ")}, rev) VALUES ${placeholders} ON CONFLICT(id) DO UPDATE SET ${assignments} WHERE excluded.updated_at >= ${table}.updated_at`,
      params
    });
  }
  return statements;
}

function readCursor(cursors, table) {
  const cursor = cursors && cursors[table];
  const rev = cursor && Number.isFinite(Number(cursor.rev)) ? Math.trunc(Number(cursor.rev)) : 0;
  const id = cursor && typeof cursor.id === "string" ? cursor.id : "";
  return { rev: rev < 0 ? 0 : rev, id };
}

function buildDeletes(table, ids) {
  const statements = [];
  for (let i = 0; i < ids.length; i += MAX_BOUND_PARAMS) {
    const chunk = ids.slice(i, i + MAX_BOUND_PARAMS);
    statements.push({ sql: `DELETE FROM ${table} WHERE id IN (${chunk.map(() => "?").join(", ")})`, params: chunk });
  }
  return statements;
}

function buildTombstones(table, gone, recordedAt) {
  const perStatement = Math.max(1, Math.floor(MAX_BOUND_PARAMS / 4));
  const statements = [];
  for (let i = 0; i < gone.length; i += perStatement) {
    const chunk = gone.slice(i, i + perStatement);
    const placeholders = chunk.map(() => "(?, ?, ?, (SELECT value FROM sync_rev WHERE id = 1), ?)").join(", ");
    const params = [];
    for (const entry of chunk) params.push(table, entry.id, entry.deleted_at, recordedAt);
    statements.push({
      sql: `INSERT INTO tombstones (table_name, id, deleted_at, rev, recorded_at) VALUES ${placeholders} ON CONFLICT(table_name, id) DO UPDATE SET deleted_at = MAX(tombstones.deleted_at, excluded.deleted_at), rev = excluded.rev, recorded_at = excluded.recorded_at`,
      params
    });
  }
  return statements;
}

function buildTombstoneClears(table, ids) {
  const perStatement = Math.max(1, MAX_BOUND_PARAMS - 1);
  const statements = [];
  for (let i = 0; i < ids.length; i += perStatement) {
    const chunk = ids.slice(i, i + perStatement);
    statements.push({
      sql: `DELETE FROM tombstones WHERE table_name = ? AND id IN (${chunk.map(() => "?").join(", ")})`,
      params: [table, ...chunk]
    });
  }
  return statements;
}

async function sync(request, env) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "invalid_json" }, 400);

  const mutations = Array.isArray(payload.mutations) ? payload.mutations : [];
  if (mutations.length > MAX_MUTATIONS) return json({ error: "too_many_mutations" }, 413);

  const now = Date.now();
  const clientRev = Number.isInteger(payload.rev) && payload.rev >= 0 ? payload.rev : null;
  const syncedAt = payload.syncedAt !== undefined && payload.syncedAt !== null && Number.isFinite(Number(payload.syncedAt)) ? Math.trunc(Number(payload.syncedAt)) : null;

  if (mutations.length === 0 && clientRev !== null && payload.deletions !== undefined) {
    const meta = await env.DB.prepare("SELECT value, deletions FROM sync_rev WHERE id = 1").first();
    if (meta && meta.value === clientRev && meta.deletions === payload.deletions) {
      return json({ upToDate: true, rev: meta.value, deletions: meta.deletions, syncedAt: now });
    }
  }

  const grouped = new Map(TABLES.map((table) => [table, new Map()]));
  const rejected = [];
  for (const mutation of mutations) {
    const table = mutation && mutation.table;
    if (!Object.hasOwn(SCHEMA, table)) continue;
    const input = mutation.row || {};
    const id = text(input.id);
    if (!id) continue;
    if (input.deleted_at) {
      grouped.get(table).set(id, { deleted: true, id, deleted_at: Math.max(0, int(input.deleted_at) ?? now) });
      continue;
    }
    try {
      grouped.get(table).set(id, normalizeRow(table, input));
    } catch (error) {
      rejected.push(String(error.message).slice(0, 120));
    }
  }
  if (rejected.length > 0) logError({ kind: "sync", message: `${rejected.length} rows rejected`, stack: rejected.slice(0, 5).join("\n"), route: "/api/sync" });

  const lookupQueries = [];
  const lookupMeta = [];
  for (const [table, rows] of grouped) {
    const allIds = [...rows.keys()];
    for (let i = 0; i < allIds.length; i += MAX_BOUND_PARAMS) {
      const chunk = allIds.slice(i, i + MAX_BOUND_PARAMS);
      lookupMeta.push({ kind: "existing", table });
      lookupQueries.push(env.DB.prepare(`SELECT * FROM ${table} WHERE id IN (${chunk.map(() => "?").join(", ")})`).bind(...chunk));
    }
    const keptIds = [...rows.values()].filter((row) => !row.deleted).map((row) => row.id);
    const perQuery = Math.max(1, MAX_BOUND_PARAMS - 1);
    for (let i = 0; i < keptIds.length; i += perQuery) {
      const chunk = keptIds.slice(i, i + perQuery);
      lookupMeta.push({ kind: "tombstone", table });
      lookupQueries.push(env.DB.prepare(`SELECT id, deleted_at FROM tombstones WHERE table_name = ? AND id IN (${chunk.map(() => "?").join(", ")})`).bind(table, ...chunk));
    }
  }
  const existingRows = new Map(TABLES.map((table) => [table, new Map()]));
  const tombstones = new Map(TABLES.map((table) => [table, new Map()]));
  if (lookupQueries.length > 0) {
    const found = await env.DB.batch(lookupQueries);
    found.forEach((result, index) => {
      const { kind, table } = lookupMeta[index];
      const map = (kind === "existing" ? existingRows : tombstones).get(table);
      for (const row of result.results || []) map.set(row.id, kind === "existing" ? row : row.deleted_at);
    });
  }

  const upserts = [];
  const deletes = [];
  const tombstoneOps = [];
  const conflicts = new Map(TABLES.map((table) => [table, []]));
  let blocked = false;
  for (const [table, rows] of grouped) {
    const tableExisting = existingRows.get(table);
    const tableTombstones = tombstones.get(table);
    const kept = [];
    const cleared = [];
    const gone = [];
    for (const row of rows.values()) {
      const current = tableExisting.get(row.id);
      if (row.deleted) {
        if (current && current.updated_at > row.deleted_at) {
          conflicts.get(table).push(current);
          continue;
        }
        gone.push(row);
        continue;
      }
      if (current && current.updated_at > row.updated_at) {
        conflicts.get(table).push(current);
        continue;
      }
      const deletedAt = tableTombstones.get(row.id);
      if (deletedAt !== undefined) {
        if (deletedAt >= row.updated_at) {
          blocked = true;
          continue;
        }
        cleared.push(row.id);
      }
      kept.push(row);
    }
    if (kept.length > 0) upserts.push(...buildUpserts(table, kept));
    if (cleared.length > 0) tombstoneOps.push(...buildTombstoneClears(table, cleared));
    if (gone.length > 0) {
      deletes.push(...buildDeletes(table, gone.map((entry) => entry.id)));
      tombstoneOps.push(...buildTombstones(table, gone, now));
    }
  }

  if (upserts.length + deletes.length > 0) {
    await env.DB.batch([
      env.DB.prepare("UPDATE sync_rev SET value = value + 1, deletions = deletions + ?1 WHERE id = 1").bind(deletes.length > 0 ? 1 : 0),
      ...[...upserts, ...deletes, ...tombstoneOps].map((s) => env.DB.prepare(s.sql).bind(...s.params))
    ]);
  }

  const cursors = payload.cursors || {};
  const pulls = TABLES.map((table) => {
    const cursor = readCursor(cursors, table);
    return env.DB.prepare(
      `SELECT * FROM ${table} WHERE (rev, id) > (?1, ?2) ORDER BY rev, id LIMIT ?3`
    ).bind(cursor.rev, cursor.id, PULL_LIMIT);
  });

  const results = await env.DB.batch([...pulls, env.DB.prepare("SELECT value, deletions FROM sync_rev WHERE id = 1")]);
  const changes = {};
  const nextCursors = {};
  let hasMore = false;

  TABLES.forEach((table, index) => {
    const rows = results[index].results || [];
    const seenIds = new Set(rows.map((row) => row.id));
    const extras = conflicts.get(table).filter((row) => !seenIds.has(row.id));
    changes[table] = extras.length ? [...rows, ...extras] : rows;
    const cursor = readCursor(cursors, table);
    const last = rows[rows.length - 1];
    nextCursors[table] = last ? { rev: last.rev, id: last.id } : cursor;
    if (rows.length === PULL_LIMIT) hasMore = true;
  });

  const { value: rev, deletions } = results[TABLES.length].results[0];
  let live = null;
  let removed = null;
  if (payload.deletions !== deletions || blocked) {
    if (!blocked && clientRev !== null && clientRev > 0 && syncedAt !== null && now - syncedAt < TOMBSTONE_SYNC_WINDOW_MS) {
      const dead = (await env.DB.prepare("SELECT table_name, id FROM tombstones WHERE rev > ?1").bind(clientRev).all()).results || [];
      removed = {};
      for (const row of dead) {
        if (Object.hasOwn(SCHEMA, row.table_name)) (removed[row.table_name] ||= []).push(row.id);
      }
    } else {
      const ids = await env.DB.batch(TABLES.map((table) => env.DB.prepare(`SELECT id FROM ${table}`)));
      live = Object.fromEntries(TABLES.map((table, index) => [table, (ids[index].results || []).map((row) => row.id)]));
    }
  }

  return json({ cursors: nextCursors, changes, hasMore, rev, deletions, live, removed, syncedAt: now });
}

const REPORT_WINDOW_MS = 60000;
const REPORT_LIMIT = 20;
let reportWindow = 0;
let reportCount = 0;

function logError(entry) {
  console.error(
    JSON.stringify({
      error: {
        kind: String(entry.kind || "error").slice(0, 20),
        message: String(entry.message || "").slice(0, 300),
        stack: String(entry.stack || "").slice(0, 1000) || null,
        route: String(entry.route || "").slice(0, 120) || null,
        agent: String(entry.agent || "").slice(0, 200) || null
      }
    })
  );
}

const STALE_FINISHED_MS = 7 * 86400000;
const TOMBSTONE_TTL_MS = 30 * 86400000;
const TOMBSTONE_SYNC_WINDOW_MS = TOMBSTONE_TTL_MS - 86400000;

async function sweep(env, now = Date.now()) {
  const cutoff = now - STALE_FINISHED_MS;
  const checks = [
    [
      "workout_sets",
      env.DB.prepare(
        "DELETE FROM workout_sets WHERE done_at IS NULL AND workout_exercise_id IN (SELECT we.id FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id WHERE w.finished_at IS NOT NULL AND w.finished_at < ?1) RETURNING id"
      ).bind(cutoff)
    ],
    [
      "workout_exercises",
      env.DB.prepare(
        "DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE finished_at IS NOT NULL AND finished_at < ?1) AND id NOT IN (SELECT workout_exercise_id FROM workout_sets) RETURNING id"
      ).bind(cutoff)
    ],
    [
      "workouts",
      env.DB.prepare(
        "DELETE FROM workouts WHERE finished_at IS NOT NULL AND finished_at < ?1 AND id NOT IN (SELECT workout_id FROM workout_exercises) RETURNING id"
      ).bind(cutoff)
    ],
    ...ORPHANS.map(([table, sql]) => [table, env.DB.prepare(sql)])
  ];
  const results = await env.DB.batch([...checks.map(([, query]) => query), env.DB.prepare("DELETE FROM tombstones WHERE recorded_at < ?1").bind(now - TOMBSTONE_TTL_MS)]);
  const swept = new Map();
  checks.forEach(([table], index) => {
    const rows = results[index].results || [];
    if (rows.length === 0) return;
    const ids = swept.getOrInsert(table, []);
    for (const row of rows) ids.push(row.id);
  });
  if (swept.size > 0) {
    const tombstoneOps = [];
    for (const [table, ids] of swept) {
      tombstoneOps.push(...buildTombstones(table, [...new Set(ids)].map((id) => ({ id, deleted_at: now })), now));
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE sync_rev SET value = value + 1, deletions = deletions + 1 WHERE id = 1"),
      ...tombstoneOps.map((s) => env.DB.prepare(s.sql).bind(...s.params))
    ]);
  }
}

const BACKUP_EVERY_MS = 7 * 86400000 - 3600000;
const BACKUPS_KEPT = 8;
const BACKUP_TABLES = TABLES.filter((table) => table !== "prefs");

async function backup(env, now) {
  const last = await env.DB.prepare("SELECT MAX(at) AS at FROM backups").first("at");
  if (last !== null && now - last < BACKUP_EVERY_MS) return;
  const results = await env.DB.batch([
    ...BACKUP_TABLES.map((table) => env.DB.prepare(`SELECT ${Object.keys(SCHEMA[table]).join(", ")} FROM ${table}`)),
    env.DB.prepare("SELECT value FROM prefs WHERE id = 'groups'")
  ]);
  const data = Object.fromEntries(BACKUP_TABLES.map((table, index) => [table, results[index].results || []]));
  try {
    data.groups = JSON.parse(results[BACKUP_TABLES.length].results[0].value);
  } catch {}
  data.groups ||= { order: [], names: {} };
  const gzip = new Blob([JSON.stringify({ exportedAt: new Date(now).toISOString(), data })]).stream().pipeThrough(new CompressionStream("gzip"));
  await env.DB.batch([
    env.DB.prepare("INSERT INTO backups (at, data) VALUES (?1, ?2)").bind(now, await new Response(gzip).bytes()),
    env.DB.prepare("DELETE FROM backups WHERE at < (SELECT at FROM backups ORDER BY at DESC LIMIT 1 OFFSET ?1)").bind(BACKUPS_KEPT - 1)
  ]);
}

const reportCron = (error) => logError({ kind: "cron", message: String(error && error.message ? error.message : error), stack: error && error.stack, route: "/cron" });

async function handleReport(request) {
  const now = Date.now();
  if (now - reportWindow > REPORT_WINDOW_MS) {
    reportWindow = now;
    reportCount = 0;
  }
  if (reportCount >= REPORT_LIMIT) return json({ ok: true });
  reportCount += 1;
  const payload = await request.json().catch(() => null);
  const message = payload && typeof payload.message === "string" ? payload.message.trim() : "";
  if (!message) return json({ ok: true });
  logError({ ...payload, message, agent: request.headers.get("user-agent") });
  return json({ ok: true });
}

const PUSH_HOST = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const PUSH_WINDOW_MS = 3600000;
const PUSH_GRACE_MS = 5000;

function pushEndpoint(value) {
  if (typeof value !== "string" || value.length > 1000) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && PUSH_HOST.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

function keyLength(value) {
  try {
    return typeof value === "string" ? base64UrlDecode(value).length : 0;
  } catch {
    return 0;
  }
}

async function schedulePush(request, env) {
  const payload = (await request.json().catch(() => null)) || {};
  const subscription = payload.subscription || {};
  const keys = subscription.keys || {};
  const endpoint = pushEndpoint(subscription.endpoint);
  const now = Date.now();
  const at = payload.delayMs === undefined ? Number(payload.at) : now + Math.round(Number(payload.delayMs));
  const title = typeof payload.title === "string" ? payload.title.trim().slice(0, 120) : "";
  const body = typeof payload.body === "string" ? payload.body.trim().slice(0, 240) : "";
  if (!endpoint || keyLength(keys.p256dh) !== 65 || keyLength(keys.auth) !== 16 || !title || !(at >= now - PUSH_GRACE_MS && at <= now + PUSH_WINDOW_MS)) {
    return json({ error: "invalid_push" }, 400);
  }
  const origin = new URL(request.url).origin;
  let target = null;
  if (typeof payload.navigate === "string" && payload.navigate) {
    try {
      target = new URL(payload.navigate.slice(0, 200), origin);
    } catch {}
  }
  const scheduled = await env.REST.getByName(endpoint).schedule({
    subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
    at,
    title,
    body,
    navigate: target && target.origin === origin ? target.href : `${origin}/`,
    subject: origin
  });
  if (scheduled === false) return json({ error: "push_gone" }, 410);
  return json({ ok: true });
}

async function cancelPush(request, env) {
  const payload = (await request.json().catch(() => null)) || {};
  const endpoint = pushEndpoint(payload.endpoint);
  if (!endpoint) return json({ error: "invalid_push" }, 400);
  await env.REST.getByName(endpoint).cancel();
  return json({ ok: true });
}

const ROUTES = {
  "/api/push/cancel": cancelPush,
  "/api/push/schedule": schedulePush,
  "/api/report": handleReport,
  "/api/sync": sync
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/signin") return Response.redirect(new URL("/", url));
    const route = Object.hasOwn(ROUTES, url.pathname) ? ROUTES[url.pathname] : null;
    if (!route) return json({ error: "not_found" }, 404);
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin") return json({ error: "cross_site" }, 403);
    const access = await checkAccess(request, url, env);
    if (access === "unavailable") return json({ error: "access_unavailable" }, 503);
    if (access !== "ok") return json({ error: "forbidden" }, 403);
    try {
      return await route(request, env, ctx);
    } catch (error) {
      console.error(JSON.stringify({ api_failed: url.pathname, error: String(error && error.message).slice(0, 200) }));
      return json({ error: "request_failed" }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        await sweep(env, controller.scheduledTime).catch(reportCron);
        await backup(env, controller.scheduledTime).catch(reportCron);
      })()
    );
  }
};
