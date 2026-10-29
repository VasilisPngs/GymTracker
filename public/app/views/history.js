import { el, icon, iconButton, moreButton, stepper, popMenu, confirmDialog, emptyState, notFound, setIndex, loading } from "../dom.js";
import { t, tn, LOCALE, formatter, relativeDay, daysBetween } from "../i18n.js";
import { workoutHistory, finishedWorkout, updateWorkoutSet, discardWorkout, groupName } from "../store.js";
import { goBack, previousPath } from "../router.js";
import { requestSync, syncEvents } from "../sync.js";
import { report } from "../report.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

const setCount = (session) => session.entries.reduce((total, entry) => total + entry.sets.length, 0);

const workoutName = (row) => row.title || t("startEmpty");

function duration(row) {
  const minutes = Math.max(1, Math.round((row.finished_at - row.started_at) / 60000));
  return formatter(Intl.DurationFormat, { style: "short" }).format({ hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

export function dayLabel(time) {
  const days = daysBetween(time, Date.now());
  if (days < 2) {
    const text = relativeDay(time);
    return text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1);
  }
  if (days < 7) return formatter(Intl.DateTimeFormat, { weekday: "long" }).format(time);
  return formatter(Intl.DateTimeFormat, { day: "numeric", month: "short", year: new Date(time).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).format(time);
}

export function historyRow(session) {
  const row = session.workout;
  return el("a", { class: "list-item action", href: `/stats/workout/${row.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [
      el("div", { text: workoutName(row) }),
      el("div", { class: "supporting", text: [tn(session.entries.length, "exercise"), tn(setCount(session), "set"), duration(row)].join(" · ") })
    ]),
    el("span", { class: "trailing", text: dayLabel(row.started_at) }),
    icon("chevron")
  ]);
}

export function renderHistory(container) {
  barLead.append(iconButton("back", t("back"), () => goBack("/stats")));
  container.dataset.title = t("historyTitle");
  const sessions = workoutHistory();
  if (sessions.length === 0) {
    const state = emptyState("dumbbell", t("historyEmpty"), t("historyEmptyHint"));
    state.classList.add("page");
    container.append(state);
    return;
  }
  const format = formatter(Intl.DateTimeFormat, { month: "long", year: "numeric" });
  const months = new Map();
  for (const session of sessions) {
    const label = format.format(session.workout.started_at);
    months.set(label, [...(months.get(label) || []), session]);
  }
  for (const [label, list] of months) {
    container.append(el("section", { class: "group" }, [el("h2", { text: label }), el("div", { class: "list" }, list.map(historyRow))]));
  }
}

function parentPath() {
  const previous = previousPath();
  return previous && previous.startsWith("/stats") ? previous : "/stats/history";
}

function recordMenu(row, anchor, parent) {
  popMenu(anchor, [
    [
      {
        icon: "trash",
        label: t("deleteWorkout"),
        onSelect: async () => {
          if (!(await confirmDialog(t("deleteWorkout"), t("deleteWorkoutBody"), t("delete")))) return;
          await discardWorkout(row.id);
          goBack(parent);
        }
      }
    ]
  ]);
}

function recordSet(set, index) {
  return el("div", { class: "set-grid plan" }, [
    setIndex(index),
    stepper(set.weight_kg, 2.5, 0, (value) => updateWorkoutSet(set.id, { weight_kg: value }), { decimal: true, label: `${t("colWeight")}, ${t("setNumber", { n: index + 1 })}` }),
    stepper(set.reps, 1, 0, (value) => updateWorkoutSet(set.id, { reps: value }), { label: `${t("colReps")}, ${t("setNumber", { n: index + 1 })}` })
  ]);
}

const analyses = new Map();

const askAnalysis = (id) => fetch("/api/analysis", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });

const nextSync = () =>
  new Promise((resolve) => {
    syncEvents.addEventListener("synced", resolve, { once: true });
    setTimeout(resolve, 15000);
  });

async function loadAnalysis(id) {
  await requestSync(true);
  let response = await askAnalysis(id);
  if (response.status === 404) {
    await nextSync();
    response = await askAnalysis(id);
  }
  if (!response.ok) {
    if (response.status !== 401 && response.status !== 403) report("api", `${response.status} /api/analysis`, "");
    throw new Error(String(response.status));
  }
  return response.json();
}

function analysisPanel(session, cards) {
  const body = loading();
  const panel = el("section", { class: "group" }, [el("h2", { text: t("analysisTitle") }), body]);
  const key = JSON.stringify(session.entries.map(({ item, sets }) => [item.id, sets.map((set) => [set.weight_kg, set.reps])]));
  const show = ({ summary, notes }) => {
    body.replaceWith(el("p", { class: "note", text: summary }));
    for (const { item, text } of notes) cards.get(item)?.after(el("p", { class: "note", text }));
  };
  const cached = analyses.get(session.workout.id);
  if (cached && cached.key === key) {
    show(cached.data);
    return panel;
  }
  loadAnalysis(session.workout.id).then(
    (data) => {
      analyses.set(session.workout.id, { key, data });
      if (panel.isConnected) show(data);
    },
    () => panel.remove()
  );
  return panel;
}

export function renderRecord(container, params) {
  const parent = parentPath();
  barLead.append(iconButton("back", t("back"), () => goBack(parent)));
  const session = finishedWorkout(params.id);
  if (!session) {
    container.append(notFound(t("workoutNotFound")));
    return;
  }
  const row = session.workout;
  barActions.append(moreButton(t("moreOptions"), (event) => recordMenu(row, event.currentTarget, parent)));
  const thisYear = new Date(row.started_at).getFullYear() === new Date().getFullYear();
  const when = formatter(Intl.DateTimeFormat, { weekday: "long", day: "numeric", month: "long", year: thisYear ? undefined : "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(row.started_at);
  container.dataset.title = workoutName(row);
  container.dataset.subtitle = [duration(row), tn(setCount(session), "set")].join(" · ");
  const cards = new Map();
  const sections = session.entries.map(({ item, exercise: owner, sets }) => {
    const card = el("div", { class: "exercise-card" }, [
      el("div", { class: "set-grid plan header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") })]),
      ...sets.map(recordSet)
    ]);
    cards.set(item.id, card);
    return el("section", { class: "group" }, [el("h2", { text: `${owner.name} (${groupName(owner.muscle_group)})` }), card]);
  });
  sections[sections.length - 1].append(el("p", { class: "note", text: t("recordNote") }));
  container.append(el("p", { class: "note", text: when }), analysisPanel(session, cards), ...sections);
}
