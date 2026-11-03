import { el, icon, iconButton, emptyState, notFound } from "../dom.js";
import { t, tn, formatter, number, weightFormat, pluralForm } from "../i18n.js";
import { recentBreakdown, exerciseProgress, workoutHistory, groupName } from "../store.js";
import { sparkline, progressChart } from "../chart.js";
import { historyRow, dayLabel } from "./history.js";
import { navigate, goBack } from "../router.js";

const barLead = document.getElementById("bar-lead");

const RECENT = 3;

const tenths = (value) => Math.round(value * 10) / 10;

function delta(value, before) {
  if (before === null) return null;
  const change = tenths(tenths(value) - tenths(before));
  if (change === 0) return el("span", { class: "delta", text: "–" });
  return el("span", { class: "delta num" }, [change > 0 ? icon("arrowUp", t("increase")) : icon("arrowDown", t("decrease")), number(Math.abs(change))]);
}

function stat(label, value, before) {
  return el("div", { class: "stat" }, [el("span", { class: "supporting", text: label }), el("div", { class: "stat-value" }, [el("b", { text: number(value) }), delta(value, before)])]);
}

const weighted = (set) => (set.weight_kg || 0) > 0;

function setLabel(set) {
  return weighted(set) ? `${weightFormat().format(set.weight_kg)} × ${set.reps || 0}` : tn(set.reps || 0, "rep");
}

function lifts(sessions) {
  const ranges = new Map();
  for (const { best } of sessions) {
    const [low, high] = ranges.get(best.weight_kg) || [Infinity, -Infinity];
    ranges.set(best.weight_kg, [Math.min(low, best.reps || 0), Math.max(high, best.reps || 0)]);
  }
  return sessions.map(({ at, value, best }) => {
    const [low, high] = ranges.get(best.weight_kg);
    return { at, value, lift: weighted(best) && high > low ? ((best.reps || 0) - low) / (high - low) : 0 };
  });
}

function progressRow({ exercise: owner, sessions }) {
  const last = sessions[sessions.length - 1];
  return el("a", { class: "list-item action", href: `/stats/exercise/${owner.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [el("div", { text: `${owner.name} (${groupName(owner.muscle_group)})` }), el("div", { class: "supporting", text: `${setLabel(last.best)} · ${dayLabel(last.at)}` })]),
    sessions.length > 1 ? sparkline(lifts(sessions.slice(-12))) : null,
    icon("chevron")
  ]);
}

function recentWorkouts() {
  const history = workoutHistory();
  return el("section", { class: "group" }, [
    el("h2", { text: t("statWorkouts") }),
    el("div", { class: "list" }, [
      ...history.slice(0, RECENT).map(historyRow),
      history.length > RECENT ? el("button", { class: "list-item action add", type: "button", onclick: () => navigate("/stats/history") }, [el("span", { class: "grow", text: t("showAll") }), icon("chevron")]) : null
    ])
  ]);
}

export function renderStats(container) {
  container.dataset.title = t("statsTitle");
  const progress = exerciseProgress();
  if (progress.length === 0) {
    const state = emptyState("chart", t("noStats"), t("noStatsHint"));
    state.classList.add("page");
    container.append(state);
    return;
  }
  const { current, baseline } = recentBreakdown();
  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("lastWeek") }),
      el("div", { class: "stat-grid" }, [stat(t("statWorkouts"), current.workouts, baseline ? baseline.workouts : null), stat(t("statSets"), current.sets, baseline ? baseline.sets : null)]),
      baseline ? el("p", { class: "note", text: t("baselineWas", { workouts: tn(baseline.workouts, "workout"), sets: tn(baseline.sets, "set") }) }) : null
    ]),
    recentWorkouts()
  );
  const before = baseline ? baseline.byGroup : {};
  const groups = [...new Set([...Object.keys(current.byGroup), ...Object.keys(before)])].sort(
    (a, b) => (current.byGroup[b] || 0) - (current.byGroup[a] || 0) || (before[b] || 0) - (before[a] || 0)
  );
  if (groups.length) {
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: t("setsPerGroup") }),
        el(
          "div",
          { class: "list" },
          groups.map((group) =>
            el("div", { class: "list-item" }, [
              el("span", { class: "grow", text: groupName(group) }),
              el("span", { class: "trailing num", text: number(current.byGroup[group] || 0) }),
              delta(current.byGroup[group] || 0, baseline ? before[group] || 0 : null)
            ])
          )
        )
      ])
    );
  }
  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("progressPerExercise") }),
      el("div", { class: "list" }, progress.map(progressRow))
    ])
  );
}

export function renderProgress(container, params) {
  barLead.append(iconButton("back", t("back"), () => goBack("/stats")));
  const progress = exerciseProgress().find((entry) => entry.exercise.id === params.id);
  if (!progress) {
    container.append(notFound(t("exerciseNotFound")));
    return;
  }
  const { exercise: owner, sessions } = progress;
  const latest = sessions[sessions.length - 1];
  container.dataset.title = owner.name;
  container.dataset.subtitle = groupName(owner.muscle_group);
  const label = el("span", { class: "supporting" });
  const value = el("b");
  const unit = el("span", { class: "supporting" });
  const detail = el("span", { class: "supporting" });
  const show = (session) => {
    const parts = weightFormat().formatToParts(session.value);
    label.textContent = weighted(session.best) ? t("heaviestSet") : t("mostReps");
    value.textContent = weighted(session.best) ? parts.filter((part) => part.type !== "unit" && part.type !== "literal").map((part) => part.value).join("") : number(session.value);
    unit.textContent = weighted(session.best) ? parts.find((part) => part.type === "unit").value : pluralForm(session.value, "rep");
    detail.textContent = weighted(session.best) ? `${tn(session.best.reps || 0, "rep")} · ${dayLabel(session.at)}` : dayLabel(session.at);
  };
  show(latest);
  const axis = formatter(Intl.DateTimeFormat, { day: "numeric", month: "short" });
  const chart = progressChart(lifts(sessions), {
    format: number,
    whole: !weighted(latest.best),
    axis: (time) => axis.format(time),
    onSelect: (index) => show(index === null ? latest : sessions[index])
  });
  container.append(
    el("section", { class: "group" }, [
      el("div", { class: "chart-card" }, [el("div", { class: "chart-head" }, [label, el("div", { class: "chart-value" }, [value, unit]), detail]), chart]),
      el("p", { class: "note", text: weighted(latest.best) ? t("progressNote") : t("repsNote") })
    ]),
    el("section", { class: "group" }, [
      el("h2", { text: t("statWorkouts") }),
      el(
        "div",
        { class: "list" },
        sessions
          .slice()
          .reverse()
          .map((session) =>
            el("a", { class: "list-item action", href: `/stats/workout/${session.workout}`, "data-link": "" }, [
              el("span", { class: "grow" }, [el("div", { text: setLabel(session.best) }), el("div", { class: "supporting", text: dayLabel(session.at) })]),
              icon("chevron")
            ])
          )
      )
    ])
  );
}
