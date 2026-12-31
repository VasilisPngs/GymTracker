import { el, icon, iconButton, keepFocus } from "../dom.js";
import { emptyState, notFound, chipStrip, filterChip, pageHead } from "../ui.js";
import { t, tn, formatter, number, weightFormat, pluralForm } from "../i18n.js";
import { recentBreakdown, exerciseProgress, workoutHistory, groupOrder, groupName } from "../store.js";
import { readLocal, writeLocal } from "../storage.js";
import { sparkline, progressChart } from "../chart.js";
import { historyRow, dayLabel } from "./history.js";
import { navigate, goBack } from "../router.js";

const barLead = document.getElementById("bar-lead");

const RECENT = 3;
const GROUP_KEY = "gymtracker.statsGroup";

const tenths = (value) => Math.round(value * 10) / 10;

function delta(value, before) {
  if (before === null) return null;
  const change = tenths(tenths(value) - tenths(before));
  if (change === 0) return el("span", { class: "delta", text: "–" });
  return el("span", { class: `delta num ${change > 0 ? "up" : "down"}` }, [change > 0 ? icon("arrowUp", t("increase")) : icon("arrowDown", t("decrease")), number(Math.abs(change))]);
}

function stat(label, value, before) {
  return el("div", { class: "stat" }, [
    el("span", { class: "supporting", text: label }),
    el("div", { class: "stat-value" }, [el("b", { text: number(value) }), delta(value, before)]),
    before === null ? null : el("span", { class: "supporting", text: t("averageBefore", { value: number(before) }) })
  ]);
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
  const trend = sessions.filter((session) => weighted(session.best) === weighted(last.best));
  return el("a", { class: "list-item action", href: `/stats/exercise/${owner.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [el("div", { text: `${owner.name} (${groupName(owner.muscle_group)})` }), el("div", { class: "supporting", text: `${setLabel(last.best)} · ${dayLabel(last.at)}` })]),
    trend.length > 1 ? sparkline(lifts(trend.slice(-12))) : null
  ]);
}

function recentWorkouts() {
  const history = workoutHistory();
  return el("section", { class: "group" }, [
    el("h2", { text: t("statWorkouts") }),
    el("div", { class: "list" }, [
      ...history.slice(0, RECENT).map(historyRow),
      history.length > RECENT ? el("button", { class: "list-item action", type: "button", onclick: () => navigate("/stats/history") }, [el("span", { class: "grow", text: t("showAll") })]) : null
    ])
  ]);
}

export function renderStats(container) {
  container.dataset.title = t("statsTitle");
  container.append(pageHead(t("statsTitle")));
  const progress = exerciseProgress();
  if (progress.length === 0) {
    const state = emptyState("chart", t("noStats"), t("noStatsHint"));
    state.classList.add("page");
    container.append(state);
    return;
  }
  const { current, baseline } = recentBreakdown();
  const lead = [
    el("section", { class: "group" }, [
      el("h2", { text: t("lastWeek") }),
      el("div", { class: "stat-grid" }, [stat(t("statWorkouts"), current.workouts, baseline ? baseline.workouts : null), stat(t("statSets"), current.sets, baseline ? baseline.sets : null)])
    ]),
    recentWorkouts()
  ];
  const before = baseline ? baseline.byGroup : {};
  const groups = [...new Set([...Object.keys(current.byGroup), ...Object.keys(before)])].sort(
    (a, b) => (current.byGroup[b] || 0) - (current.byGroup[a] || 0) || (before[b] || 0) - (before[a] || 0)
  );
  if (groups.length) {
    lead.push(
      el("section", { class: "group" }, [
        el("h2", { text: t("setsPerGroup") }),
        el(
          "div",
          { class: "list" },
          groups.map((group) =>
            el("div", { class: "list-item" }, [
              el("span", { class: "grow", text: groupName(group) }),
              el("span", { class: "metric num", text: number(current.byGroup[group] || 0) }),
              delta(current.byGroup[group] || 0, baseline ? before[group] || 0 : null)
            ])
          )
        )
      ])
    );
  }
  const used = new Set(progress.map((entry) => entry.exercise.muscle_group));
  const order = groupOrder();
  const progressGroups = [...order.filter((id) => used.has(id)), ...[...used].filter((id) => !order.includes(id))];
  const stored = readLocal(GROUP_KEY);
  let active = progressGroups.includes(stored) ? stored : null;
  const progressSection = el("section", { class: "group" });
  const paintProgress = () => {
    const chip = (group, label) =>
      filterChip(label, group === active, () => {
        if (group === active) return;
        active = group;
        writeLocal(GROUP_KEY, group);
        paintProgress();
      });
    const chips = progressGroups.length > 1 ? chipStrip([chip(null, t("all")), ...progressGroups.map((group) => chip(group, groupName(group)))]) : null;
    const shown = active ? progress.filter((entry) => entry.exercise.muscle_group === active) : progress;
    keepFocus(progressSection, () =>
      progressSection.replaceChildren(
        ...[el("h2", { text: t("progressPerExercise") }), chips, el("div", { class: "list progress-grid" }, shown.map(progressRow))].filter(Boolean)
      )
    );
  };
  paintProgress();
  container.append(el("div", { class: "panes" }, [el("div", { class: "pane-fixed" }, lead), el("div", { class: "pane-main" }, progressSection)]));
}

export function renderProgress(container, params) {
  barLead.append(iconButton("back", t("back"), () => goBack("/stats")));
  const progress = exerciseProgress().find((entry) => entry.exercise.id === params.id);
  if (!progress) {
    container.append(notFound(t("exerciseNotFound")));
    return;
  }
  const { exercise: owner, sessions } = progress;
  const weightedSessions = sessions.filter((session) => weighted(session.best));
  const bodyweightSessions = sessions.filter((session) => !weighted(session.best));
  const mixed = weightedSessions.length > 0 && bodyweightSessions.length > 0;
  let mode = weighted(sessions[sessions.length - 1].best) ? "weighted" : "bodyweight";
  const group = groupName(owner.muscle_group);
  container.dataset.title = owner.name;
  container.dataset.subtitle = group;
  const axis = formatter(Intl.DateTimeFormat, { day: "numeric", month: "short" });
  const chartSection = el("section", { class: "group" });
  const paintChart = () => {
    const active = mode === "weighted" ? weightedSessions : bodyweightSessions;
    const latest = active[active.length - 1];
    const label = el("span", { class: "supporting" });
    const value = el("b");
    const unit = el("span", { class: "supporting" });
    const detail = el("span", { class: "supporting" });
    const show = (session) => {
      const parts = weightFormat().formatToParts(session.value);
      label.textContent = weighted(session.best) ? t("heaviestSet") : t("mostReps");
      value.textContent = weighted(session.best) ? parts.filter((part) => part.type !== "unit" && part.type !== "literal").map((part) => part.value).join("") : number(session.value);
      unit.textContent = weighted(session.best) ? parts.find((part) => part.type === "unit")?.value || "" : pluralForm(session.value, "rep");
      detail.textContent = weighted(session.best) ? `${tn(session.best.reps || 0, "rep")} · ${dayLabel(session.at)}` : dayLabel(session.at);
    };
    show(latest);
    const chart = progressChart(lifts(active), {
      format: (tick) => formatter(Intl.NumberFormat, { maximumFractionDigits: 2 }).format(tick),
      whole: mode !== "weighted",
      axis: (time) => axis.format(time),
      label: mode === "weighted" ? t("heaviestSet") : t("mostReps"),
      describe: (index) => `${setLabel(active[index].best)}, ${dayLabel(active[index].at)}`,
      onSelect: (index) => show(index === null ? latest : active[index])
    });
    const chips = mixed
      ? chipStrip([
          filterChip(t("colWeight"), mode === "weighted", () => {
            if (mode === "weighted") return;
            mode = "weighted";
            paintChart();
          }),
          filterChip(t("modeBodyweight"), mode === "bodyweight", () => {
            if (mode === "bodyweight") return;
            mode = "bodyweight";
            paintChart();
          })
        ])
      : null;
    keepFocus(chartSection, () =>
      chartSection.replaceChildren(
        ...[
          chips,
          el("div", { class: "chart-card" }, [
            el("div", { class: "chart-head" }, [label, el("div", { class: "chart-value" }, [value, unit]), detail]),
            chart,
            mode === "weighted" ? el("div", { class: "supporting", text: t("progressNote") }) : null
          ])
        ].filter(Boolean)
      )
    );
  };
  paintChart();
  container.append(
    pageHead(owner.name, group),
    el("div", { class: "panes supporting-panes" }, [
      el("div", { class: "pane-main" }, chartSection),
      el("div", { class: "pane-fixed" }, [
        el("section", { class: "group" }, [
          el("h2", { text: t("statWorkouts") }),
          el(
            "div",
            { class: "list" },
            sessions
              .toReversed()
              .map((session) =>
                el("a", { class: "list-item action", href: `/stats/workout/${session.workout}`, "data-link": "" }, [
                  el("span", { class: "grow" }, [el("div", { text: setLabel(session.best) }), el("div", { class: "supporting", text: dayLabel(session.at) })])
                ])
              )
          )
        ])
      ])
    ])
  );
}
