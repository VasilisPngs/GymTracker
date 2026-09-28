import { el, icon, clear, formatDate, formatNumber, searchField } from "../dom.js";
import { MUSCLE_GROUPS, list, weeklyBreakdown, exerciseSessions, nameKey } from "../store.js";
import { t, muscleGroupName, exerciseMuscleName, tn } from "../i18n.js";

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

export function renderStats(container) {
  const buckets = weeklyBreakdown(8);
  const current = buckets[buckets.length - 1];
  const previous = buckets[buckets.length - 2];

  container.append(el("div", { class: "list-bar" }, [el("h1", { text: t("statsTitle") })]));

  container.append(
    el("div", { class: "stat-grid" }, [
      el("div", { class: "stat" }, [
        el("b", { class: "num", text: String(current.workouts) }),
        el("span", { class: "tiny", text: t("workoutsThisWeek") })
      ]),
      el("div", { class: "stat" }, [
        el("b", { class: "num", text: String(current.sets) }),
        el("span", { class: "tiny", text: t("workingSetsLabel") })
      ])
    ])
  );

  container.append(
    el("div", {
      class: "tiny",
      text: t("lastWeekWas", { sessions: tn(previous.workouts, "session"), sets: tn(previous.sets, "set") })
    })
  );

  const muscles = MUSCLE_GROUPS.map((group) => ({
    group,
    value: current.byMuscle[group] || 0,
    before: previous.byMuscle[group] || 0
  }))
    .filter((row) => row.value > 0 || row.before > 0)
    .sort((a, b) => b.value - a.value || b.before - a.before);

  if (muscles.length > 0) {
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: t("setsPerMuscle") }),
        el("div", { class: "card flush" }, [
          el("div", { class: "list compact" }, [
            el("div", { class: "list-item cols head" }, [
              el("span", { text: t("muscleCol") }),
              el("span", { text: t("thisWeekCol") }),
              el("span", { text: t("lastWeekCol") })
            ]),
            ...muscles.map((row) =>
              el("div", { class: "list-item cols" }, [
                el("span", { text: muscleGroupName(row.group) }),
                el("span", { class: "num", text: formatNumber(row.value) }),
                el("span", { class: "num soft", text: formatNumber(row.before) })
              ])
            )
          ])
        ])
      ])
    );
  }

  const progress = progressRows();
  if (progress.length > 0) {
    const listNode = el("div", { class: "list" });
    let query = "";
    const paint = () => {
      clear(listNode);
      const needle = nameKey(query);
      const matches = progress.filter((row) => !needle || nameKey(row.exercise.name).includes(needle));
      if (matches.length === 0) {
        listNode.append(el("div", { class: "empty", text: t("noExerciseMatch") }));
        return;
      }
      for (const row of matches) {
        listNode.append(
          el("a", { class: "list-item", href: `/exercise/${row.exercise.id}`, "data-link": "" }, [
            el("span", { class: "grow" }, [
              el("div", { text: row.exercise.name }),
              el("div", { class: "tiny", text: exerciseMuscleName(row.exercise) })
            ]),
            el("span", { class: "row-value num" }, [`${formatNumber(row.weight)} kg × ${row.reps}`, row.trend ? icon(row.trend) : null]),
            icon("chevron")
          ])
        );
      }
    };
    paint();

    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: t("progressPerExercise") }),
        searchField({
          placeholder: t("searchExercises"),
          oninput: (event) => {
            query = event.target.value;
            paint();
          }
        }),
        el("div", { class: "card flush" }, listNode)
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
          buckets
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
}
