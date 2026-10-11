import { el, icon, emptyState } from "../dom.js";
import { t, tn, locale, number, weightFormat, pluralForm } from "../i18n.js";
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
  return el("span", { class: "delta num" }, [icon(change > 0 ? "arrowUp" : "arrowDown"), number(Math.abs(change))]);
}

function stat(label, value, before) {
  return el("div", { class: "card stat" }, [el("span", { class: "tiny", text: label }), el("div", { class: "stat-value" }, [el("b", { class: "num", text: number(value) }), delta(value, before)])]);
}

const weighted = (set) => (set.weight_kg || 0) > 0;

function setLabel(set) {
  return weighted(set) ? `${weightFormat().format(set.weight_kg)} × ${set.reps || 0}` : tn(set.reps || 0, "rep");
}

const valueLabel = (session) => (weighted(session.best) ? weightFormat().format(session.value) : tn(session.value, "rep"));

function progressRow({ exercise: owner, sessions }) {
  const last = sessions[sessions.length - 1];
  return el("a", { class: "list-item", href: `/stats/exercise/${owner.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [el("div", { text: owner.name }), el("div", { class: "tiny", text: `${setLabel(last.best)} · ${dayLabel(last.at)}` })]),
    sessions.length > 1 ? sparkline(sessions.slice(-12).map((session) => session.value)) : null,
    icon("chevron")
  ]);
}

function recentWorkouts() {
  const history = workoutHistory();
  return el("section", { class: "group" }, [
    el("h2", { text: t("statWorkouts") }),
    el("div", { class: "card flush" }, [
      el("div", { class: "list" }, history.slice(0, RECENT).map(historyRow)),
      history.length > RECENT ? el("button", { class: "list-action", type: "button", text: t("showAll"), onclick: () => navigate("/stats/history") }) : null
    ])
  ]);
}

export function renderStats(container) {
  container.append(el("h1", { text: t("statsTitle") }));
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
      baseline ? el("p", { class: "tiny group-note", text: t("baselineWas", { workouts: tn(baseline.workouts, "workout"), sets: tn(baseline.sets, "set") }) }) : null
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
          { class: "card flush" },
          el(
            "div",
            { class: "list" },
            groups.map((group) =>
              el("div", { class: "list-item" }, [
                el("span", { class: "grow", text: groupName(group) }),
                el("span", { class: "row-value num", text: number(current.byGroup[group] || 0) }),
                delta(current.byGroup[group] || 0, baseline ? before[group] || 0 : null)
              ])
            )
          )
        ),
        el("p", { class: "tiny group-note", text: baseline ? t("groupNote") : t("groupNoteNew") })
      ])
    );
  }
  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("progressPerExercise") }),
      el("div", { class: "card flush" }, el("div", { class: "list" }, progress.map(progressRow))),
      el("p", { class: "tiny group-note", text: t("progressNote") })
    ])
  );
}

export function renderProgress(container, params) {
  barLead.append(el("button", { class: "bar-btn", type: "button", onclick: () => goBack("/stats") }, icon("back")));
  const progress = exerciseProgress().find((entry) => entry.exercise.id === params.id);
  if (!progress) {
    container.append(el("div", { class: "empty", text: t("exerciseNotFound") }));
    return;
  }
  const { exercise: owner, sessions } = progress;
  const latest = sessions[sessions.length - 1];
  container.append(el("div", { class: "large-title" }, [el("h1", { text: owner.name }), el("div", { class: "tiny", text: groupName(owner.muscle_group) })]));
  const label = el("span", { class: "tiny" });
  const value = el("b", { class: "num" });
  const unit = el("span", { class: "tiny" });
  const detail = el("span", { class: "tiny" });
  const show = (session) => {
    const parts = weightFormat().formatToParts(session.value);
    label.textContent = weighted(session.best) ? t("heaviestSet") : t("mostReps");
    value.textContent = weighted(session.best) ? parts.filter((part) => part.type !== "unit" && part.type !== "literal").map((part) => part.value).join("") : number(session.value);
    unit.textContent = weighted(session.best) ? parts.find((part) => part.type === "unit").value : pluralForm(session.value, "rep");
    detail.textContent = weighted(session.best) ? `${tn(session.best.reps || 0, "rep")} · ${dayLabel(session.at)}` : dayLabel(session.at);
  };
  show(latest);
  const axis = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" });
  const chart = progressChart(sessions, {
    format: number,
    axis: (time) => axis.format(time),
    onSelect: (index) => show(index === null ? latest : sessions[index])
  });
  const first = sessions[0];
  const summary =
    sessions.length > 1
      ? t("chartSummary", { name: owner.name, from: valueLabel(first), start: axis.format(first.at), to: valueLabel(latest), end: axis.format(latest.at) })
      : t("chartSingle", { name: owner.name, value: valueLabel(latest), date: axis.format(latest.at) });
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", summary);
  container.append(
    el("section", { class: "group" }, [
      el("div", { class: "card" }, [el("div", { class: "chart-head" }, [label, el("div", { class: "chart-value" }, [value, unit]), detail]), chart]),
      el("p", { class: "tiny group-note", text: weighted(latest.best) ? t("progressNote") : t("repsNote") })
    ]),
    el("section", { class: "group" }, [
      el("h2", { text: t("statWorkouts") }),
      el(
        "div",
        { class: "card flush" },
        el(
          "div",
          { class: "list" },
          sessions
            .slice()
            .reverse()
            .map((session) =>
              el("a", { class: "list-item", href: `/stats/workout/${session.workout}`, "data-link": "" }, [
                el("span", { class: "grow" }, [el("div", { text: setLabel(session.best) }), el("div", { class: "tiny", text: dayLabel(session.at) })]),
                icon("chevron")
              ])
            )
        )
      )
    ])
  );
}
