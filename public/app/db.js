const DB_NAME = "gymtracker";
const DB_VERSION = 8;

export const TABLES = ["exercises", "exercise_sets", "prefs", "programs", "program_exercises", "workouts", "workout_exercises", "workout_sets"];

let dbPromise = null;

export function readLocal(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const existing = [...db.objectStoreNames].sort();
      if (existing.length && existing.join() !== [...TABLES, "outbox", "meta"].sort().join()) for (const name of existing) db.deleteObjectStore(name);
      const ensure = (name, keyPath) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      };
      for (const table of TABLES) ensure(table, "id");
      ensure("outbox", ["table", "id"]);
      ensure("meta", "key");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        location.reload();
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("database_blocked"));
    };
  });
  return dbPromise;
}

async function transact(stores, mode, run) {
  const db = await openDatabase();
  const tx = db.transaction(stores, mode);
  const settled = new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("transaction_aborted"));
  });
  let result;
  try {
    result = await run(tx);
  } catch (error) {
    settled.catch(() => {});
    try {
      tx.abort();
    } catch {}
    throw error;
  }
  await settled;
  return result;
}

export async function readAll(table) {
  return transact([table], "readonly", (tx) => promisify(tx.objectStore(table).getAll()));
}

export async function readAllTables() {
  return transact(TABLES, "readonly", async (tx) => {
    const entries = await Promise.all(TABLES.map(async (table) => [table, await promisify(tx.objectStore(table).getAll())]));
    return Object.fromEntries(entries);
  });
}

const channel = new BroadcastChannel("gymtracker");

export function notifyTabs(kind) {
  channel.postMessage(kind);
}

export function onTabMessage(handler) {
  channel.addEventListener("message", (event) => handler(event.data));
}

function sameRow(current, incoming) {
  if (!current || current.deleted_at) return false;
  for (const key of Object.keys(incoming)) {
    if (key === "rev") continue;
    if ((current[key] ?? null) !== (incoming[key] ?? null)) return false;
  }
  return true;
}

export async function writeRows(entries) {
  if (entries.length === 0) return;
  const stamp = crypto.randomUUID();
  const stores = [...new Set(entries.map((entry) => entry.table))];
  await transact([...stores, "outbox"], "readwrite", (tx) => {
    const outbox = tx.objectStore("outbox");
    for (const entry of entries) {
      tx.objectStore(entry.table).put(entry.row);
      outbox.put({ table: entry.table, id: entry.row.id, queued_at: stamp });
    }
  });
  notifyTabs("write");
}

export async function applyRemote(changes) {
  const tables = Object.keys(changes).filter((table) => TABLES.includes(table) && changes[table].length > 0);
  if (tables.length === 0) return 0;
  return transact([...tables, "outbox"], "readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    let applied = 0;
    for (const table of tables) {
      const store = tx.objectStore(table);
      for (const row of changes[table]) {
        const pending = await promisify(outbox.get([table, row.id]));
        if (pending) continue;
        const current = await promisify(store.get(row.id));
        if (sameRow(current, row)) continue;
        store.put(row);
        applied += 1;
      }
    }
    return applied;
  });
}

async function dropOutbox(entries) {
  await transact(["outbox"], "readwrite", (tx) => {
    const outbox = tx.objectStore("outbox");
    for (const entry of entries) outbox.delete([entry.table, entry.id]);
  });
}

export async function listOutbox(limit) {
  const entries = await transact(["outbox"], "readonly", (tx) => promisify(tx.objectStore("outbox").getAll()));
  entries.sort((a, b) => TABLES.indexOf(a.table) - TABLES.indexOf(b.table));
  const slice = entries.slice(0, limit);
  if (slice.length === 0) return { total: entries.length, items: [] };
  const stores = [...new Set(slice.map((entry) => entry.table))];
  const missing = [];
  const items = await transact(stores, "readonly", async (tx) => {
    const collected = [];
    for (const entry of slice) {
      const row = await promisify(tx.objectStore(entry.table).get(entry.id));
      if (row) collected.push({ table: entry.table, id: entry.id, queued_at: entry.queued_at, row });
      else missing.push(entry);
    }
    return collected;
  });
  if (missing.length > 0) await dropOutbox(missing);
  return { total: entries.length - missing.length, items };
}

export async function clearOutbox(items) {
  if (items.length === 0) return;
  await transact(["outbox"], "readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    for (const item of items) {
      const current = await promisify(outbox.get([item.table, item.id]));
      if (current && current.queued_at === item.queued_at) outbox.delete([item.table, item.id]);
    }
  });
}

export async function countOutbox() {
  return transact(["outbox"], "readonly", (tx) => promisify(tx.objectStore("outbox").count()));
}

export async function getMeta(key, fallback) {
  const record = await transact(["meta"], "readonly", (tx) => promisify(tx.objectStore("meta").get(key)));
  return record ? record.value : fallback;
}

export async function setMeta(key, value) {
  await transact(["meta"], "readwrite", (tx) => {
    tx.objectStore("meta").put({ key, value });
  });
}

export async function prune(live = null, removed = null) {
  return transact([...TABLES, "outbox"], "readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    let count = 0;
    const missing = [];
    for (const table of TABLES) {
      const keep = live && Array.isArray(live[table]) ? new Set(live[table]) : null;
      const drop = removed && Array.isArray(removed[table]) ? new Set(removed[table]) : null;
      const store = tx.objectStore(table);
      const rows = await promisify(store.getAll());
      const present = new Set();
      for (const row of rows) {
        if (!row.deleted_at && (!keep || keep.has(row.id)) && (!drop || !drop.has(row.id))) {
          present.add(row.id);
          continue;
        }
        if (await promisify(outbox.get([table, row.id]))) {
          present.add(row.id);
          continue;
        }
        store.delete(row.id);
        count += 1;
      }
      if (keep && keep.size > 0 && [...keep].some((id) => !present.has(id))) missing.push(table);
    }
    return { removed: count, missing };
  });
}
