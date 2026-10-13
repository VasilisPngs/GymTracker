import { el } from "./dom.js";
import { startShell, scrollViewTop, watchBars, placeLens } from "./shell.js";
import { initStore, storeEvents } from "./store.js";
import { startSync, syncEvents, getSyncState } from "./sync.js";
import { currentRoute, navigation, startRouter } from "./router.js";
import { renderWorkout } from "./views/workout.js";
import { renderExercises, renderExercise } from "./views/cards.js";
import { renderStats, renderProgress } from "./views/stats.js";
import { renderHistory, renderRecord } from "./views/history.js";
import { renderSettings, renderGroups } from "./views/settings.js";
import { t, applyLanguage, i18nEvents } from "./i18n.js";
import { applyTheme, themeEvents } from "./theme.js";
import { resting } from "./timer.js";
import { loadPush } from "./push.js";

const view = document.getElementById("view");
const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");
const tabs = [...document.querySelectorAll(".tab")];

const VIEWS = {
  workout: renderWorkout,
  exercises: renderExercises,
  exercise: renderExercise,
  stats: renderStats,
  history: renderHistory,
  record: renderRecord,
  progress: renderProgress,
  settings: renderSettings,
  groups: renderGroups
};

const DEPTH = { exercise: 1, groups: 1, history: 1, progress: 1, record: 2 };

const TAB_LABELS = { workout: "tabWorkout", exercises: "tabExercises", stats: "tabStats", settings: "tabSettings" };

let lastRouteKey = "";
let lastTab = "";
let deferredRender = false;
let pressing = false;
const positions = new Map();
let banner = null;

function isEditing() {
  const active = document.activeElement;
  if (view.querySelector(".swiping, .sorting")) return true;
  return Boolean(active) && view.contains(active) && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);
}

function render() {
  const route = currentRoute();
  const key = `${route.name}:${route.params.id || ""}`;
  if (isEditing()) {
    deferredRender = true;
    if (key !== lastRouteKey) document.activeElement.blur();
    return;
  }
  deferredRender = false;
  const { restore, animate } = navigation();
  for (const tab of tabs) {
    tab.classList.toggle("current", tab.getAttribute("href") === route.tab);
    const label = tab.querySelector("span");
    if (label) label.textContent = t(TAB_LABELS[tab.dataset.route]);
  }
  placeLens(animate);
  const changed = key !== lastRouteKey;
  const from = DEPTH[lastRouteKey.split(":")[0]] || 0;
  const to = DEPTH[route.name] || 0;
  const direction = animate && changed && route.tab === lastTab && from !== to ? (to > from ? "push" : "pop") : null;
  if (changed) positions.set(lastRouteKey, scrollY);
  const update = () => {
    view.replaceChildren();
    barLead.replaceChildren();
    barActions.replaceChildren();
    delete view.dataset.title;
    delete view.dataset.editing;
    VIEWS[route.name](view, route.params);
    if (changed) {
      lastRouteKey = key;
      lastTab = route.tab;
      if (restore && positions.has(key)) scrollTo({ top: positions.get(key), behavior: "instant" });
      else scrollViewTop();
    }
    watchBars();
  };
  if (direction && document.startViewTransition && !document.documentElement.dataset.nav) {
    document.documentElement.dataset.nav = direction;
    const transition = document.startViewTransition(update);
    transition.finished.finally(() => delete document.documentElement.dataset.nav);
  } else {
    update();
  }
}

function paintBanner() {
  const state = getSyncState();
  if (state.status === "auth" && !banner) {
    banner = el("div", { class: "banner" }, [
      el("span", { text: t("sessionExpired") }),
      el("button", { class: "btn small", type: "button", text: t("statusSignIn"), onclick: signIn })
    ]);
    document.body.append(banner);
  }
  if (state.status !== "auth" && banner) {
    banner.remove();
    banner = null;
  }
}

function signIn() {
  location.href = `/?signin=${Date.now()}`;
}

const UPDATE_CHECK_MS = 60000;

function watchServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const replacing = Boolean(navigator.serviceWorker.controller);
  let updated = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (replacing) updated = true;
  });
  navigator.serviceWorker.register("/sw.js").then((registration) => {
    let checkedAt = Date.now();
    addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        if (updated && !resting() && !isEditing() && !document.querySelector("dialog[open]")) location.reload();
        return;
      }
      if (Date.now() - checkedAt < UPDATE_CHECK_MS) return;
      checkedAt = Date.now();
      registration.update().catch(() => {});
    });
  });
}

function renderDeferred() {
  setTimeout(() => {
    if (deferredRender && !pressing && !isEditing()) render();
  }, 0);
}

function release() {
  setTimeout(() => {
    pressing = false;
    renderDeferred();
  }, 0);
}

document.addEventListener("pointerdown", () => (pressing = true), true);
document.addEventListener("pointerup", release, true);
document.addEventListener("pointercancel", release, true);
view.addEventListener("focusout", renderDeferred);
view.addEventListener("swipeend", renderDeferred);

async function boot() {
  startShell();
  if (new URL(location.href).searchParams.has("signin")) history.replaceState({}, "", location.pathname);
  applyLanguage();
  applyTheme();
  await initStore();
  await loadPush();
  storeEvents.addEventListener("changed", () => render());
  i18nEvents.addEventListener("changed", () => render());
  themeEvents.addEventListener("changed", () => render());
  syncEvents.addEventListener("state", paintBanner);
  startRouter(render);
  paintBanner();
  await startSync();
  watchServiceWorker();
}

boot().catch((error) => {
  barLead.replaceChildren();
  barActions.replaceChildren();
  view.replaceChildren(
    el("div", { class: "empty" }, [
      el("p", { text: String(error && error.message) === "database_blocked" ? t("storageBlocked") : t("storageFailed") }),
      el("button", { class: "btn primary", type: "button", text: t("reload"), onclick: () => location.reload() })
    ])
  );
});
