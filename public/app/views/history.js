import { el, icon, stepper, popMenu, confirmAction } from "../dom.js";
import { t, tn, locale, relativeDay } from "../i18n.js";
import { workoutHistory, finishedWorkout, updateWorkoutSet, discardWorkout } from "../store.js";
import { goBack, previousPath } from "../router.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

const DAY_MS = 86400000;

const setCount = (session) => session.entries.reduce((total, entry) => total + entry.sets.length, 0);

const workoutName = (row) => row.title || t("startEmpty");

function startOfDay(time) {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  return day;
}

function duration(row) {
  const minutes = Math.max(1, Math.round((row.finished_at - row.started_at) / 60000));
  return new Intl.DurationFormat(locale(), { style: "short" }).format({ hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

export function dayLabel(time) {
  const day = startOfDay(time);
  const today = startOfDay(Date.now());
  const days = Math.round((today - day) / DAY_MS);
  if (days < 2) {
    const text = relativeDay(time);
    return text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
  }
  if (days < 7) return new Intl.DateTimeFormat(locale(), { weekday: "long" }).format(time);
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: day.getFullYear() === today.getFullYear() ? undefined : "numeric" }).format(time);
}

export function historyRow(session) {
  const row = session.workout;
  return el("a", { class: "list-item", href: `/stats/workout/${row.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [
      el("div", { text: workoutName(row) }),
      el("div", { class: "tiny", text: [tn(session.entries.length, "exercise"), tn(setCount(session), "set"), duration(row)].join(" · ") })
    ]),
    el("span", { class: "row-value", text: dayLabel(row.started_at) }),
    icon("chevron")
  ]);
}

export function renderHistory(container) {
  barLead.append(el("button", { class: "bar-btn", type: "button", onclick: () => goBack("/stats") }, icon("back")));
  container.append(el("h1", { text: t("historyTitle") }));
  const sessions = workoutHistory();
  if (sessions.length === 0) {
    container.append(el("div", { class: "empty", text: t("historyEmpty") }));
    return;
  }
  const format = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" });
  const months = new Map();
  for (const session of sessions) {
    const label = format.format(session.workout.started_at);
    months.set(label, [...(months.get(label) || []), session]);
  }
  for (const [label, list] of months) {
    container.append(el("section", { class: "group" }, [el("h2", { text: label }), el("div", { class: "card flush" }, el("div", { class: "list" }, list.map(historyRow)))]));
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
        danger: true,
        onSelect: async () => {
          if (!(await confirmAction(anchor, t("deleteWorkout"), t("deleteWorkoutBody"), t("delete")))) return;
          await discardWorkout(row.id);
          goBack(parent);
        }
      }
    ]
  ]);
}

function recordSet(set, index) {
  return el("div", { class: "set-grid plan" }, [
    el("span", { class: "set-index", text: String(index + 1) }),
    stepper(set.weight_kg, 2.5, 0, (value) => updateWorkoutSet(set.id, { weight_kg: value }), { decimal: true }),
    stepper(set.reps, 1, 0, (value) => updateWorkoutSet(set.id, { reps: value }))
  ]);
}

export function renderRecord(container, params) {
  const parent = parentPath();
  barLead.append(el("button", { class: "bar-btn", type: "button", onclick: () => goBack(parent) }, icon("back")));
  const session = finishedWorkout(params.id);
  if (!session) {
    container.append(el("div", { class: "empty", text: t("workoutNotFound") }));
    return;
  }
  const row = session.workout;
  barActions.append(el("button", { class: "bar-btn", type: "button", onclick: (event) => recordMenu(row, event.currentTarget, parent) }, icon("more")));
  const thisYear = new Date(row.started_at).getFullYear() === new Date().getFullYear();
  const when = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", year: thisYear ? undefined : "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(row.started_at);
  container.append(el("div", { class: "large-title" }, [el("h1", { text: workoutName(row) }), el("div", { class: "tiny", text: [when, duration(row), tn(setCount(session), "set")].join(" · ") })]));
  const sections = session.entries.map(({ exercise: owner, sets }) =>
    el("section", { class: "group" }, [
      el("h2", { text: owner.name }),
      el("div", { class: "card flush" }, [
        el("div", { class: "set-grid plan header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") })]),
        ...sets.map(recordSet)
      ])
    ])
  );
  sections[sections.length - 1].append(el("p", { class: "tiny group-note", text: t("recordNote") }));
  container.append(...sections);
}
