import { el, startTooltips, startArrowKeys, keepFocus } from "./dom.js";
import { startShell, scrollViewTop, watchBars } from "./shell.js";
import { initStore, storeEvents } from "./store.js";
import { startSync, syncEvents, getSyncState } from "./sync.js";
import { currentRoute, navigation, startRouter } from "./router.js";
import { renderWorkout } from "./views/workout.js";
import { renderExercises, renderExercise } from "./views/cards.js";
import { renderStats, renderProgress } from "./views/stats.js";
import { renderHistory, renderRecord } from "./views/history.js";
import { renderSettings, renderGroups } from "./views/settings.js";
import { t, applyLanguage, i18nEvents } from "./i18n.js";
import { applyTheme } from "./theme.js";
import { resting } from "./timer.js";
import { loadPush } from "./push.js";

const app = document.getElementById("app");
const view = document.getElementById("view");
const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");
const tabs = [...document.querySelectorAll(".nav-item")];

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
    const current = tab.getAttribute("href") === route.tab;
    tab.classList.toggle("current", current);
    tab.ariaSelected = String(current);
    tab.tabIndex = current ? 0 : -1;
    const label = tab.querySelector(".nav-label");
    if (label) label.textContent = t(TAB_LABELS[tab.dataset.route]);
  }
  const changed = key !== lastRouteKey;
  const from = DEPTH[lastRouteKey.split(":")[0]] || 0;
  const to = DEPTH[route.name] || 0;
  const lateral = from !== to ? (to > from ? "push" : "pop") : null;
  const direction = animate && changed && lastTab ? (route.tab === lastTab ? lateral : "tab") : null;
  if (changed) positions.set(lastRouteKey, scrollY);
  const draw = () => {
    view.replaceChildren();
    barLead.replaceChildren();
    barActions.replaceChildren();
    delete view.dataset.title;
    delete view.dataset.subtitle;
    delete view.dataset.editing;
    VIEWS[route.name](view, route.params);
  };
  const update = () => {
    if (changed) draw();
    else keepFocus(app, draw);
    if (changed) {
      lastRouteKey = key;
      lastTab = route.tab;
      if (restore && positions.has(key)) scrollTo({ top: positions.get(key), behavior: "instant" });
      else scrollViewTop();
    }
    watchBars();
  };
  if (direction && !document.documentElement.dataset.nav && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
    banner = el("div", { class: "banner", role: "alert" }, [
      el("span", { text: t("sessionExpired") }),
      el("button", { class: "btn text", type: "button", text: t("statusSignIn"), onclick: signIn })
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

const TAB_KEYS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

document.querySelector(".navbar").addEventListener("keydown", (event) => {
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  if (event.key === " ") {
    event.preventDefault();
    return event.target.click();
  }
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : TAB_KEYS[event.key] ? (index + TAB_KEYS[event.key] + tabs.length) % tabs.length : -1;
  if (next < 0) return;
  event.preventDefault();
  tabs[next].focus();
});

async function boot() {
  startShell();
  startTooltips();
  startArrowKeys();
  applyLanguage();
  applyTheme();
  await initStore();
  await loadPush();
  storeEvents.addEventListener("changed", () => render());
  i18nEvents.addEventListener("changed", () => render());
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
      el("button", { class: "btn", type: "button", text: t("reload"), onclick: () => location.reload() })
    ])
  );
});
