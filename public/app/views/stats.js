import { el, icon, emptyState } from "../dom.js";
import { t, tn, locale, relativeDay } from "../i18n.js";
import { recentBreakdown, exerciseProgress, groupName } from "../store.js";
import { sparkline } from "../chart.js";

const number = (value) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);

function delta(value, before) {
  if (before === null) return null;
  const change = Math.round((value - before) * 10) / 10;
  if (change === 0) return el("span", { class: "delta", text: "–" });
  return el("span", { class: "delta num" }, [icon(change > 0 ? "arrowUp" : "arrowDown"), number(Math.abs(change))]);
}

function stat(label, value, before) {
  return el("div", { class: "card stat" }, [el("span", { class: "tiny", text: label }), el("div", { class: "stat-value" }, [el("b", { class: "num", text: number(value) }), delta(value, before)])]);
}

function setLabel(set) {
  if (!((set.weight_kg || 0) > 0)) return `${number(set.reps || 0)} ${t("colReps").toLocaleLowerCase(locale())}`;
  const kilograms = new Intl.NumberFormat(locale(), { style: "unit", unit: "kilogram", maximumFractionDigits: 2, useGrouping: false });
  return `${kilograms.format(set.weight_kg)} × ${set.reps || 0}`;
}

function progressRow({ exercise: owner, sessions }) {
  const last = sessions[sessions.length - 1];
  return el("div", { class: "list-item" }, [
    el("span", { class: "grow" }, [el("div", { text: owner.name }), el("div", { class: "tiny", text: `${setLabel(last.best)} · ${relativeDay(last.at)}` })]),
    sessions.length > 1 ? sparkline(sessions.slice(-12).map((session) => session.value)) : null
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
    ])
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
