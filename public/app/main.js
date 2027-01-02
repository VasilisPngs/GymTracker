import { el, startTooltips, startArrowKeys, keepFocus } from "./dom.js";
import { closeDialogs } from "./dialogs.js";
import { setFab, persistentSnackbar } from "./ui.js";
import { startShell, scrollViewTop, watchBars } from "./shell.js";
import { initStore, storeEvents } from "./store.js";
import { startSync, syncEvents, getSyncState } from "./sync.js";
import { currentRoute, navigation, startRouter } from "./router.js";
import { renderWorkout } from "./views/workout.js";
import { renderExercises, renderExercise } from "./views/cards.js";
import { renderStats, renderProgress } from "./views/stats.js";
import { renderHistory, renderRecord } from "./views/history.js";
import { renderSettings, renderGroups } from "./views/settings.js";
import { t } from "./i18n.js";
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
let activeTransition = null;
const positions = new Map();

function isEditing() {
  const active = document.activeElement;
  if (view.querySelector(".swiping, .sorting")) return true;
  return Boolean(active) && view.contains(active) && active.matches("input:not([type=checkbox],[type=radio]), textarea");
}

const hasDialog = () => Boolean(document.querySelector("dialog[open]:not(.retint)"));

function render(force = false) {
  const route = currentRoute();
  const key = `${route.name}:${route.params.id || ""}`;
  if (!force && (isEditing() || pressing || hasDialog())) {
    deferredRender = true;
    if (key !== lastRouteKey && isEditing()) document.activeElement?.blur();
    if (key === lastRouteKey) return;
  }
  if (key !== lastRouteKey && isEditing()) document.activeElement?.blur();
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
  if (changed) {
    closeDialogs();
    positions.set(lastRouteKey, scrollY);
  }
  if (activeTransition) {
    activeTransition.skipTransition();
    activeTransition = null;
  }
  const draw = () => {
    view.replaceChildren();
    barLead.replaceChildren();
    barActions.replaceChildren();
    setFab(null);
    delete view.dataset.title;
    delete view.dataset.subtitle;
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
  if (direction && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const transition = document.startViewTransition({ update, types: [direction] });
    activeTransition = transition;
    transition.ready.catch(() => {});
    transition.finished.catch(() => {}).finally(() => {
      if (activeTransition === transition) activeTransition = null;
    });
  } else {
    update();
  }
}

function paintAuth() {
  if (getSyncState().status === "auth") persistentSnackbar(t("sessionExpired"), t("statusSignIn"), signIn);
  else persistentSnackbar(null);
}

function signIn() {
  location.href = "/api/signin";
}

const UPDATE_CHECK_MS = 60000;

function swScriptUrl() {
  return trustedTypes
    .createPolicy("sw", {
      createScriptURL: (url) => {
        if (url !== "/sw.js") throw new TypeError(url);
        return url;
      }
    })
    .createScriptURL("/sw.js");
}

function watchServiceWorker() {
  let replacing = Boolean(navigator.serviceWorker.controller);
  let updated = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (replacing) updated = true;
    else replacing = true;
  });
  navigator.serviceWorker.ready.then((registration) => {
    let checkedAt = Date.now();
    addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (updated && !resting() && !isEditing() && !hasDialog()) return location.reload();
      if (Date.now() - checkedAt < UPDATE_CHECK_MS) return;
      checkedAt = Date.now();
      registration.update().catch(() => {});
    });
  });
  navigator.serviceWorker.register(swScriptUrl()).catch(() => {});
}

function renderDeferred() {
  setTimeout(() => {
    if (deferredRender && !pressing && !isEditing() && !hasDialog()) render();
  }, 0);
}

let releaseTimer = 0;

function release() {
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => {
    releaseTimer = 0;
    pressing = false;
    renderDeferred();
  }, 0);
}

document.addEventListener(
  "pointerdown",
  (event) => {
    if (event.button === 0) {
      clearTimeout(releaseTimer);
      releaseTimer = 0;
      pressing = true;
    }
    const active = document.activeElement;
    if (
      active &&
      view.contains(active) &&
      ["INPUT", "TEXTAREA"].includes(active.tagName) &&
      event.target instanceof Element &&
      event.target.closest("button, a[href]") &&
      !event.target.closest(".stepper")?.contains(active)
    ) {
      active.blur();
    }
  },
  true
);
document.addEventListener("pointerup", release, true);
document.addEventListener("pointercancel", release, true);
document.addEventListener("contextmenu", release, true);
addEventListener("blur", release);
addEventListener("dialogclosed", renderDeferred);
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
  applyTheme();
  watchServiceWorker();
  await initStore();
  storeEvents.addEventListener("changed", () => render());
  syncEvents.addEventListener("state", paintAuth);
  startRouter(() => render(true));
  paintAuth();
  loadPush().then(() => render());
  await startSync();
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
