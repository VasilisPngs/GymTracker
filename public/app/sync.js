import { listOutbox, clearOutbox, applyRemote, prune, getMeta, setMeta, countOutbox, notifyTabs, onTabMessage } from "./db.js";
import { report } from "./report.js";

const ENDPOINT = "/api/sync";
const PUSH_BATCH = 100;
const REQUEST_TIMEOUT_MS = 15000;
const RETRY_BASE_MS = 4000;
const RETRY_MAX_MS = 60000;
const PULL_INTERVAL_MS = 60000;

export const syncEvents = new EventTarget();

const state = {
  status: "idle",
  pending: 0
};

let running = false;
let rerun = false;
let failures = 0;
let retryTimer = null;

export function getSyncState() {
  return { ...state };
}

function emit() {
  syncEvents.dispatchEvent(new CustomEvent("state", { detail: getSyncState() }));
}

function setStatus(status) {
  state.status = status;
  emit();
}

async function refreshPending() {
  state.pending = await countOutbox();
  emit();
}

async function postSync(body) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    report("network", `${ENDPOINT} unreachable`, error.message);
    throw error;
  }
  if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) {
    const error = new Error("auth_required");
    error.code = "auth";
    throw error;
  }
  if (!response.ok) {
    report("api", `${response.status} ${ENDPOINT}`, "");
    const error = new Error(`sync_http_${response.status}`);
    error.code = "http";
    throw error;
  }
  return response.json();
}

function scheduleRetry() {
  if (retryTimer || document.visibilityState !== "visible") return;
  const delay = Math.min(RETRY_BASE_MS * 2 ** Math.min(failures, 5), RETRY_MAX_MS);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (document.visibilityState === "visible") requestSync();
  }, delay);
}

async function cycle() {
  let guard = 0;
  let lastLive = null;
  let lastRemoved = null;
  let knownRev = await getMeta("rev", null);
  let knownDeletions = await getMeta("deletions", null);
  let knownSyncedAt = await getMeta("syncedAt", null);
  while (guard < 25) {
    guard += 1;
    const { total, items } = await listOutbox(PUSH_BATCH);
    const cursors = await getMeta("cursors", {});
    const payload = {
      cursors,
      rev: knownRev,
      deletions: knownDeletions,
      syncedAt: knownSyncedAt,
      mutations: items.map((item) => ({ table: item.table, row: item.row }))
    };
    const result = await postSync(payload);
    if (result.upToDate) {
      if (result.syncedAt && (!knownSyncedAt || result.syncedAt - knownSyncedAt > 86400000)) {
        knownSyncedAt = result.syncedAt;
        await setMeta("syncedAt", knownSyncedAt);
      }
      return;
    }
    await clearOutbox(items);
    const applied = await applyRemote(result.changes || {});
    await setMeta("cursors", result.cursors || cursors);
    if (result.live) {
      lastLive = result.live;
      lastRemoved = null;
    } else if (lastLive) {
      for (const item of items) {
        if (!item.row.deleted_at && Array.isArray(lastLive[item.table])) lastLive[item.table].push(item.row.id);
      }
      for (const [table, rows] of Object.entries(result.changes || {})) {
        if (Array.isArray(lastLive[table])) for (const row of rows) lastLive[table].push(row.id);
      }
    }
    if (result.removed && !lastLive) {
      lastRemoved ??= {};
      for (const [table, ids] of Object.entries(result.removed)) {
        lastRemoved[table] = [...new Set([...(lastRemoved[table] || []), ...ids])];
      }
    }
    if (lastRemoved && !lastLive) {
      const aliveByTable = new Map();
      for (const [table, rows] of Object.entries(result.changes || {})) {
        if (rows.length) aliveByTable.set(table, new Set(rows.map((row) => row.id)));
      }
      for (const item of items) {
        if (!item.row.deleted_at) {
          let set = aliveByTable.get(item.table);
          if (!set) aliveByTable.set(item.table, (set = new Set()));
          set.add(item.row.id);
        }
      }
      for (const [table, ids] of Object.entries(lastRemoved)) {
        const revived = aliveByTable.get(table);
        if (!revived) continue;
        const kept = ids.filter((id) => !revived.has(id));
        if (kept.length) lastRemoved[table] = kept;
        else delete lastRemoved[table];
      }
    }
    if (result.deletions !== undefined) knownDeletions = result.deletions;
    const live = result.live || (!result.hasMore ? lastLive : null);
    const removed = !live && !result.hasMore ? lastRemoved : null;
    const hasRemoved = Boolean(removed && Object.keys(removed).length > 0);
    const pruned = live || hasRemoved || items.some((item) => item.row.deleted_at) ? await prune(live, removed) : { removed: 0, missing: [] };
    if (applied > 0 || pruned.removed > 0) {
      syncEvents.dispatchEvent(new CustomEvent("changed"));
      notifyTabs("sync");
    } else if (items.length > 0) {
      notifyTabs("outbox");
    }
    if (pruned.missing.length > 0 && !result.hasMore) {
      const next = { ...(result.cursors || cursors) };
      for (const table of pruned.missing) next[table] = { rev: 0, id: "" };
      await setMeta("cursors", next);
      knownRev = null;
      await setMeta("rev", null);
      lastLive = null;
      lastRemoved = null;
      continue;
    }
    if (!result.hasMore) {
      lastLive = null;
      lastRemoved = null;
      if (knownDeletions !== null) await setMeta("deletions", knownDeletions);
      if (result.rev !== undefined) {
        knownRev = result.rev;
        await setMeta("rev", knownRev);
      }
      if (result.syncedAt !== undefined) {
        knownSyncedAt = result.syncedAt;
        await setMeta("syncedAt", knownSyncedAt);
      }
    }
    const remaining = total - items.length;
    if (remaining <= 0 && !result.hasMore) return;
  }
}

export async function requestSync(quiet = false) {
  if (running) {
    if (!quiet) rerun = true;
    return;
  }
  if (!navigator.onLine) {
    await refreshPending();
    setStatus("offline");
    return;
  }
  running = true;
  if (!quiet) setStatus("syncing");
  try {
    await navigator.locks.request("gymtracker-sync", cycle);
    failures = 0;
    syncEvents.dispatchEvent(new CustomEvent("synced"));
    await refreshPending();
    if (state.pending > 0) rerun = true;
    setStatus("idle");
  } catch (error) {
    failures += 1;
    await refreshPending();
    if (error && error.code === "auth") {
      setStatus("auth");
    } else if (!navigator.onLine) {
      setStatus("offline");
    } else {
      setStatus("error");
      scheduleRetry();
    }
  } finally {
    running = false;
    if (rerun) {
      rerun = false;
      requestSync();
    }
  }
}

let debounceTimer = null;
export function scheduleSync() {
  refreshPending();
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => requestSync(), 1200);
}

export async function startSync() {
  await refreshPending();
  onTabMessage(() => refreshPending());
  requestSync();
  addEventListener("online", () => {
    failures = 0;
    clearTimeout(retryTimer);
    retryTimer = null;
    requestSync();
  });
  addEventListener("offline", () => setStatus("offline"));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") requestSync();
  });
  setInterval(() => {
    if (document.visibilityState === "visible" && !retryTimer && state.status !== "auth") requestSync(true);
  }, PULL_INTERVAL_MS);
}
