import { el, icon, iconButton, moreButton } from "../dom.js";
import { openDialog, popMenu, confirmDialog } from "../dialogs.js";
import { stepper, emptyState, notFound, setIndex, swipeAction, snackbar, pageHead } from "../ui.js";
import { t, tn, LOCALE, formatter, relativeDay, daysBetween } from "../i18n.js";
import { workoutHistory, finishedWorkout, updateWorkoutSet, addFinishedWorkoutSet, deleteFinishedWorkoutSet, restoreFinishedSet, updateWorkoutDuration, discardWorkout, groupName } from "../store.js";
import { goBack, previousPath } from "../router.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

const setCount = (session) => session.entries.reduce((total, entry) => total + entry.sets.length, 0);

const workoutName = (session) => session.workout.title || [...new Set(session.entries.map(({ exercise }) => exercise.muscle_group))].map(groupName).join(" · ");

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
      el("div", { text: workoutName(session) }),
      el("div", { class: "supporting", text: [tn(session.entries.length, "exercise"), tn(setCount(session), "set"), duration(row)].join(" · ") })
    ]),
    el("span", { class: "trailing", text: dayLabel(row.started_at) })
  ]);
}

export function renderHistory(container) {
  barLead.append(iconButton("back", t("back"), () => goBack("/stats")));
  container.dataset.title = t("historyTitle");
  container.append(pageHead(t("historyTitle")));
  const sessions = workoutHistory();
  if (sessions.length === 0) {
    const state = emptyState("dumbbell", t("historyEmpty"), t("historyEmptyHint"));
    state.classList.add("page");
    container.append(state);
    return;
  }
  const format = formatter(Intl.DateTimeFormat, { month: "long", year: "numeric" });
  const months = [...Map.groupBy(sessions, (session) => format.format(session.workout.started_at))].map(([label, list]) =>
    el("section", { class: "group" }, [el("h2", { text: label }), el("div", { class: "list" }, list.map(historyRow))])
  );
  container.append(months.length > 1 ? el("div", { class: "group-grid" }, months) : months[0]);
}

function parentPath() {
  const previous = previousPath();
  return previous && previous.startsWith("/stats") ? previous : "/stats/history";
}

function editDuration(row) {
  const latest = finishedWorkout(row.id)?.workout || row;
  const current = Math.max(1, Math.round((latest.finished_at - latest.started_at) / 60000));
  openDialog((close) => [
    el("h2", { text: t("duration") }),
    stepper(current, 5, 1, (value) => value && updateWorkoutDuration(row.id, value), { max: 720, required: true, label: t("duration") }),
    el("p", { text: t("durationHint") }),
    el("div", { class: "dialog-actions" }, el("button", { class: "btn text", type: "button", text: t("done"), onclick: close }))
  ]);
}

function recordMenu(row, anchor, parent) {
  popMenu(anchor, [
    [{ icon: "timer", label: t("duration"), onSelect: () => editDuration(row) }],
    [
      {
        icon: "trash",
        label: t("deleteWorkout"),
        onSelect: async () => {
          if (!(await confirmDialog(t("deleteWorkout"), t("deleteWorkoutBody"), t("delete")))) return;
          await discardWorkout(row.id, true);
          goBack(parent);
        }
      }
    ]
  ]);
}

function recordSet(row, item, set, index, totalSets, parent) {
  let dropped = false;
  const dropSet = async () => {
    if (dropped) return false;
    dropped = true;
    if (totalSets <= 1 && !(await confirmDialog(t("deleteWorkout"), t("deleteWorkoutBody"), t("delete")))) {
      dropped = false;
      return false;
    }
    const removed = await deleteFinishedWorkoutSet(row.id, item.id, set.id);
    if (removed === "workout") goBack(parent);
    else if (removed) snackbar(t("setDeleted"), t("undo"), () => restoreFinishedSet(item.id, set.id));
    else dropped = false;
    return Boolean(removed);
  };
  const grid = el("div", { class: "set-grid plan" }, [
    setIndex(index, dropSet),
    stepper(set.weight_kg, 2.5, 0, (value) => updateWorkoutSet(set.id, { weight_kg: value }), { decimal: true, label: `${t("colWeight")}, ${t("setNumber", { n: index + 1 })}` }),
    stepper(set.reps, 1, 0, (value) => updateWorkoutSet(set.id, { reps: value }), { label: `${t("colReps")}, ${t("setNumber", { n: index + 1 })}` })
  ]);
  return swipeAction(grid, "trash", dropSet);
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
  const totalSets = setCount(session);
  barActions.append(moreButton(t("moreOptions"), (event) => recordMenu(row, event.currentTarget, parent)));
  const thisYear = new Date(row.started_at).getFullYear() === new Date().getFullYear();
  const when = formatter(Intl.DateTimeFormat, { weekday: "long", day: "numeric", month: "long", year: thisYear ? undefined : "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(row.started_at);
  const title = workoutName(session);
  const subtitle = [duration(row), tn(totalSets, "set")].join(" · ");
  container.dataset.title = title;
  container.dataset.subtitle = subtitle;
  container.append(pageHead(title, subtitle), el("p", { class: "note", text: when }));
  const sections = session.entries.map(({ item, exercise: owner, sets }) =>
    el("section", { class: "group" }, [
      el("h2", { text: `${owner.name} (${groupName(owner.muscle_group)})` }),
      el("div", { class: "exercise-card" }, [
        el("div", { class: "set-grid plan header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") })]),
        ...sets.map((set, index) => recordSet(row, item, set, index, totalSets, parent)),
        el("div", { class: "exercise-foot" }, [el("button", { class: "btn tonal grow", type: "button", onclick: () => addFinishedWorkoutSet(item.id) }, [icon("add"), t("addSet")])])
      ])
    ])
  );
  container.append(sections.length > 1 ? el("div", { class: "card-grid" }, sections) : sections[0], el("div", { class: "footer" }, [icon("info"), el("p", { text: t("recordNote") })]));
}
