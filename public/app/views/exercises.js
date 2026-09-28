import { el, icon, clear, formatDate, confirmSheet, openSheet, cancelButton } from "../dom.js";
import { MUSCLE_GROUPS, SYNERGISTS, secondaryOf, byId, exerciseSessions, exerciseHasSets, updateExercise, deleteExercise } from "../store.js";
import { sparkline } from "../chart.js";
import { navigate } from "../router.js";
import { t, muscleGroupName, exerciseMuscleName, tn } from "../i18n.js";
import { EXERCISE_TYPES, CARDIO, typeOf, typeName, isCardio, canSwitch, setLabel, describeSets, recordFor } from "../types.js";

export function renderExerciseDetail(container, params) {
  const exercise = byId("exercises", params.id);
  if (!exercise) {
    container.append(el("div", { class: "empty", text: t("exerciseNotFound") }));
    return;
  }

  const type = typeOf(exercise);
  const sessions = exerciseSessions(exercise.id);
  const record = recordFor(type, sessions.flatMap((session) => session.sets));
  const peak = (sets) => sets.reduce((top, set) => Math.max(top, record.pick(set)), 0);
  const best = peak(sessions.flatMap((session) => session.sets));

  container.append(
    el("div", { class: "list-bar" }, [
      el("div", { class: "row between" }, [
        el("div", { class: "grow" }, [
          el("h1", { text: exercise.name }),
          el("div", { class: "tiny", text: [exerciseMuscleName(exercise), typeName(type)].join(" · ") })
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
      el("div", { class: "stat" }, [el("b", { class: "num", text: best > 0 ? record.format(best) : "-" }), el("span", { class: "tiny", text: record.label })]),
      el("div", { class: "stat" }, [el("b", { class: "num", text: String(sessions.length) }), el("span", { class: "tiny", text: t("sessionsLabel") })])
    ])
  );

  if (sessions.length >= 2) {
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: record.label }),
        el("div", { class: "card" }, sparkline(sessions.map((session) => peak(session.sets)))),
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
          el("div", { class: "tiny", text: describeSets(session.sets, type) })
        ]),
        el("span", { class: "row-value num", text: session.best ? setLabel(session.best, type) : "" }),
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

export function profileEditor(initial, locked, onChange) {
  const origin = typeOf(initial);
  const profile = { type: origin, muscle_group: initial.muscle_group, secondary: initial.secondary ?? null };
  const node = el("div", { class: "muscle-editor" });
  const paint = () => {
    clear(node);
    node.append(
      el("span", { class: "tiny", text: t("exerciseType") }),
      el(
        "select",
        {
          "aria-label": t("exerciseType"),
          onchange: (event) => {
            const next = event.target.value;
            if (isCardio(next)) Object.assign(profile, { muscle_group: CARDIO, secondary: null });
            else if (profile.muscle_group === CARDIO) Object.assign(profile, { muscle_group: MUSCLE_GROUPS[0], secondary: null });
            profile.type = next;
            onChange({ ...profile });
            paint();
          }
        },
        EXERCISE_TYPES.map((type) => el("option", { value: type, text: typeName(type), selected: type === profile.type, disabled: locked && !canSwitch(origin, type) }))
      )
    );
    if (locked) node.append(el("span", { class: "tiny soft", text: t("typeLocked") }));
    if (profile.type === "bodyweight") node.append(el("span", { class: "tiny soft", text: t("signedHint") }));
    if (!isCardio(profile.type)) {
      node.append(
        muscleEditor(profile, (muscle) => {
          Object.assign(profile, muscle);
          onChange({ ...profile });
        })
      );
    }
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
    profileEditor(exercise, exerciseHasSets(exercise.id), (patch) => updateExercise(exercise.id, patch)),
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
