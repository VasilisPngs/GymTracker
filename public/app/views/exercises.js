import { el, icon, clear, formatDate, formatNumber, confirmSheet, openSheet, cancelButton } from "../dom.js";
import {
  MUSCLE_GROUPS,
  SYNERGISTS,
  secondaryOf,
  byId,
  exerciseSessions,
  personalRecords,
  updateExercise,
  deleteExercise,
  describeSets
} from "../store.js";
import { sparkline } from "../chart.js";
import { navigate } from "../router.js";
import { t, muscleGroupName, exerciseMuscleName, tn } from "../i18n.js";
import { unit, toUnit, formatWeight } from "../units.js";

export function renderExerciseDetail(container, params) {
  const exercise = byId("exercises", params.id);
  if (!exercise) {
    container.append(el("div", { class: "empty", text: t("exerciseNotFound") }));
    return;
  }

  const sessions = exerciseSessions(exercise.id);
  const records = personalRecords(exercise.id);
  const loaded = Boolean(records.heaviest && records.heaviest.weight_kg > 0);

  container.append(
    el("div", { class: "list-bar" }, [
      el("div", { class: "row between" }, [
        el("div", { class: "grow" }, [
          el("h1", { text: exercise.name }),
          el("div", {
            class: "tiny",
            text: exerciseMuscleName(exercise)
          })
        ]),
        el("button", {
          class: "btn small ghost",
          type: "button",
          "aria-label": t("exerciseOptions"),
          onclick: () => openExerciseMenu(exercise, (deleted) => deleted && navigate("/"))
        }, icon("more"))
      ])
    ])
  );

  container.append(
    el("div", { class: "stat-grid" }, [
      el("div", { class: "stat" }, [
        el("b", { class: "num", text: loaded ? formatNumber(toUnit(records.heaviest.weight_kg)) : records.mostReps ? String(records.mostReps.reps) : "-" }),
        el("span", { class: "tiny", text: loaded ? t("heaviest", { unit: unit() }) : t("mostReps") })
      ]),
      el("div", { class: "stat" }, [el("b", { class: "num", text: String(records.sessions) }), el("span", { class: "tiny", text: t("sessionsLabel") })])
    ])
  );

  if (sessions.length >= 2) {
    const chart = sparkline(sessions.map((session) => (session.best ? (loaded ? session.best.weight_kg : session.best.reps) : 0)));
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: loaded ? t("topSet") : t("mostReps") }),
        el("div", { class: "card" }, chart),
        el("p", { class: "tiny group-note", text: tn(sessions.length, "session") })
      ])
    );
  }

  if (sessions.length === 0) {
    container.append(el("div", { class: "empty", text: t("noLoggedSets") }));
    return;
  }

  const list = el("div", { class: "list" });
  for (const session of [...sessions].reverse()) {
    list.append(
      el("a", { class: "list-item", href: `/workout/${session.workout.id}`, "data-link": "" }, [
        el("span", { class: "grow" }, [
          el("div", { text: formatDate(session.workout.performed_on, true) }),
          el("div", { class: "tiny", text: describeSets(session.sets) })
        ]),
        el("span", { class: "row-value num", text: session.best ? (session.best.weight_kg > 0 ? formatWeight(session.best.weight_kg) : tn(session.best.reps, "rep")) : "" }),
        icon("chevron")
      ])
    );
  }
  container.append(el("section", { class: "group" }, [el("h2", { text: t("sessionsHeading") }), el("div", { class: "card flush" }, list)]));
}

function toggleChip(label, pressed, onToggle) {
  return el("button", {
    class: "chip",
    type: "button",
    text: label,
    "aria-pressed": pressed ? "true" : "false",
    onclick: (event) => onToggle(event.currentTarget)
  });
}

export function muscleEditor(exercise, onChange) {
  const state = { group: exercise.muscle_group, secondary: new Set(secondaryOf(exercise)) };
  const node = el("div", { class: "muscle-editor" });
  const emit = () =>
    onChange({
      muscle_group: state.group,
      secondary: MUSCLE_GROUPS.filter((group) => state.secondary.has(group)).join(",") || null
    });
  const paint = () => {
    clear(node);
    node.append(
      el("span", { class: "tiny", text: t("muscleGroup") }),
      el(
        "select",
        {
          "aria-label": t("muscleGroup"),
          onchange: (event) => {
            state.group = event.target.value;
            for (const group of [...state.secondary]) if (!SYNERGISTS[state.group].includes(group)) state.secondary.delete(group);
            emit();
            paint();
          }
        },
        MUSCLE_GROUPS.map((item) => el("option", { value: item, text: muscleGroupName(item), selected: item === state.group }))
      )
    );
    const synergists = MUSCLE_GROUPS.filter((group) => SYNERGISTS[state.group].includes(group));
    if (synergists.length === 0) return;
    node.append(
      el("span", { class: "tiny", text: t("secondaryMuscles") }),
      el(
        "div",
        { class: "chips wrap" },
        synergists.map((group) =>
          toggleChip(muscleGroupName(group), state.secondary.has(group), (chip) => {
            const active = !state.secondary.has(group);
            if (active) state.secondary.add(group);
            else state.secondary.delete(group);
            chip.setAttribute("aria-pressed", active ? "true" : "false");
            emit();
          })
        )
      )
    );
  };
  paint();
  return node;
}

export function openExerciseMenu(exercise, onChange) {
  let name = exercise.name;
  openSheet((close) => [
    el("h2", { text: t("exerciseOptions") }),
    el("input", {
      type: "text",
      value: exercise.name,
      oninput: (event) => {
        name = event.target.value;
      },
      onkeydown: (event) => event.key === "Enter" && close()
    }),
    muscleEditor(exercise, (patch) => updateExercise(exercise.id, patch)),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("deleteExercise"),
      onclick: async () => {
        close();
        const confirmed = await confirmSheet(t("deleteExercise"), t("deleteExerciseBody"), t("delete"));
        if (confirmed) {
          await deleteExercise(exercise.id);
          onChange(true);
        }
      }
    }),
    cancelButton(close, t("done"))
  ], () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== exercise.name) updateExercise(exercise.id, { name: trimmed });
    onChange(false);
  });
}
