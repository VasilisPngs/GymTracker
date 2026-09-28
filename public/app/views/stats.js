import { el, icon, clear, formatDate, formatNumber, searchField } from "../dom.js";
import { MUSCLE_GROUPS, list, weeklyBreakdown, recentBreakdown, exerciseSessions, nameKey } from "../store.js";
import { t, muscleGroupName, exerciseMuscleName, tn } from "../i18n.js";
import { setLabel } from "../units.js";

const PREVIEW_ROWS = 8;
const view = { muscle: "", expanded: false };

function progressRows() {
  const rows = [];
  for (const exercise of list("exercises")) {
    const sessions = exerciseSessions(exercise.id);
    if (sessions.length === 0) continue;
    const last = sessions[sessions.length - 1];
    const previous = sessions.length > 1 ? sessions[sessions.length - 2] : null;
    const weight = last.best ? last.best.weight_kg || 0 : 0;
    const reps = last.best ? last.best.reps || 0 : 0;
    const before = previous && previous.best ? [previous.best.weight_kg || 0, previous.best.reps || 0] : null;
    const change = before === null ? 0 : weight - before[0] || reps - before[1];
    rows.push({
      exercise,
      weight,
      reps,
      performed_on: last.workout.performed_on,
      trend: change === 0 ? null : change > 0 ? "up" : "down"
    });
  }
  return rows.sort((a, b) => (a.performed_on < b.performed_on ? 1 : a.performed_on > b.performed_on ? -1 : 0));
}

function change(value, before) {
  if (before === null) return null;
  const delta = Math.round((value - before) * 10) / 10;
  if (delta === 0) return el("span", { class: "delta soft", text: "–" });
  return el("span", { class: "delta soft num" }, [icon(delta > 0 ? "up" : "down"), formatNumber(Math.abs(delta))]);
}

function progressGroup(progress) {
  const listNode = el("div", { class: "list" });
  let query = "";

  const paint = () => {
    clear(listNode);
    const needle = nameKey(query);
    const matches = progress.filter(
      (row) => (!view.muscle || row.exercise.muscle_group === view.muscle) && (!needle || nameKey(row.exercise.name).includes(needle))
    );
    if (matches.length === 0) {
      listNode.append(el("div", { class: "empty", text: t("noExerciseMatch") }));
      return;
    }
    const capped = !needle && !view.muscle && !view.expanded && matches.length > PREVIEW_ROWS;
    for (const row of capped ? matches.slice(0, PREVIEW_ROWS) : matches) {
      listNode.append(
        el("a", { class: "list-item", href: `/exercise/${row.exercise.id}`, "data-link": "" }, [
          el("span", { class: "grow" }, [
            el("div", { text: row.exercise.name }),
            el("div", { class: "tiny", text: exerciseMuscleName(row.exercise) })
          ]),
          el("span", { class: "row-value num" }, [setLabel(row.weight, row.reps), row.trend ? icon(row.trend) : null]),
          icon("chevron")
        ])
      );
    }
    if (capped) {
      listNode.append(
        el("button", {
          class: "list-action",
          type: "button",
          text: t("showAll", { n: matches.length }),
          onclick: () => {
            view.expanded = true;
            paint();
          }
        })
      );
    }
  };

  const groups = MUSCLE_GROUPS.filter((group) => progress.some((row) => row.exercise.muscle_group === group));
  if (!groups.includes(view.muscle)) view.muscle = "";
  const picker = el(
    "select",
    {
      class: view.muscle ? "chip-select active" : "chip-select",
      "aria-label": t("muscleGroup"),
      onchange: (event) => {
        view.muscle = event.target.value;
        picker.classList.toggle("active", Boolean(view.muscle));
        paint();
      }
    },
    [
      el("option", { value: "", text: t("all"), selected: view.muscle === "" }),
      ...groups.map((group) => el("option", { value: group, text: muscleGroupName(group), selected: group === view.muscle }))
    ]
  );

  paint();
  return el("section", { class: "group" }, [
    el("h2", { text: t("progressPerExercise") }),
    el("div", { class: "filter-row" }, [
      searchField({
        class: "grow",
        placeholder: t("searchExercises"),
        oninput: (event) => {
          query = event.target.value;
          paint();
        }
      }),
      picker
    ]),
    el("div", { class: "card flush" }, listNode)
  ]);
}

export function renderStats(container, params, entering) {
  if (entering) {
    view.muscle = "";
    view.expanded = false;
  }
  const { current, baseline } = recentBreakdown();
  const weeks = weeklyBreakdown(8);

  container.append(el("div", { class: "list-bar" }, [el("h1", { text: t("statsTitle") })]));

  container.append(
    el("div", { class: "stat-grid" }, [
      el("div", { class: "stat" }, [
        el("b", { class: "num", text: String(current.workouts) }),
        el("span", { class: "tiny", text: t("workoutsRecent") })
      ]),
      el("div", { class: "stat" }, [
        el("b", { class: "num", text: formatNumber(current.sets) }),
        el("span", { class: "tiny", text: t("setsRecent") })
      ])
    ])
  );

  if (baseline) {
    container.append(
      el("div", {
        class: "tiny",
        text: t("baselineWas", { sessions: tn(Number(formatNumber(baseline.workouts)), "session"), sets: tn(Number(formatNumber(baseline.sets)), "set") })
      })
    );
  }

  const muscles = MUSCLE_GROUPS.map((group) => ({
    group,
    value: current.byMuscle[group] || 0,
    before: baseline ? baseline.byMuscle[group] || 0 : null
  }))
    .filter((row) => row.value > 0 || row.before > 0)
    .sort((a, b) => b.value - a.value || b.before - a.before);

  if (muscles.length > 0) {
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: t("setsPerMuscle") }),
        el("div", { class: "card flush" }, [
          el(
            "div",
            { class: "list compact" },
            muscles.map((row) =>
              el("div", { class: "list-item" }, [
                el("span", { class: "grow", text: muscleGroupName(row.group) }),
                el("span", { class: "value num", text: formatNumber(row.value) }),
                change(row.value, row.before)
              ])
            )
          )
        ]),
        el("p", { class: "tiny group-note", text: baseline ? t("muscleNote") : t("muscleNoteNew") })
      ])
    );
  }

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("previousWeeks") }),
      el("div", { class: "card flush" }, [
        el(
          "div",
          { class: "list compact" },
          weeks
            .slice(0, -1)
            .reverse()
            .map((bucket) =>
              el("div", { class: "list-item" }, [
                el("span", { text: formatDate(bucket.key) }),
                el("span", { class: "row-value num", text: `${tn(bucket.workouts, "session")} · ${tn(bucket.sets, "set")}` })
              ])
            )
        )
      ])
    ])
  );

  const progress = progressRows();
  if (progress.length > 0) container.append(progressGroup(progress));
}
