import { el, icon, clear, formatDate, formatNumber, plural, confirmSheet, openSheet } from "../dom.js";
import {
  MUSCLE_GROUPS,
  MUSCLE_REGIONS,
  SYNERGISTS,
  regionOf,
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
import { t, muscleGroupName, regionName, exerciseMuscleName } from "../i18n.js";

export function renderExerciseDetail(container, params) {
  const exercise = byId("exercises", params.id);
  if (!exercise) {
    container.append(el("div", { class: "empty", text: t("exerciseNotFound") }));
    return;
  }

  const sessions = exerciseSessions(exercise.id);
  const records = personalRecords(exercise.id);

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
        el("b", { class: "num", text: records.heaviest ? formatNumber(records.heaviest.weight_kg) : "-" }),
        el("span", { class: "tiny", text: t("heaviest") })
      ]),
      el("div", { class: "stat" }, [el("b", { class: "num", text: String(records.sessions) }), el("span", { class: "tiny", text: t("sessionsLabel") })])
    ])
  );

  if (sessions.length >= 2) {
    const chart = sparkline(sessions.map((session) => (session.best ? session.best.weight_kg : 0)));
    container.append(
      el("div", { class: "card" }, [
        el("div", { class: "row between" }, [el("h2", { text: t("topSet") }), el("span", { class: "tiny", text: plural(sessions.length, "session") })]),
        chart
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
        el("span", { class: "tiny num", style: "text-align:right", text: session.best ? `${formatNumber(session.best.weight_kg)} kg` : "" })
      ])
    );
  }
  container.append(el("div", { class: "card" }, [el("h2", { text: t("sessionsHeading") }), list]));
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

function regionChips(group, selected, onSelect) {
  const row = el(
    "div",
    { class: "chips wrap" },
    MUSCLE_REGIONS[group].map((region) =>
      toggleChip(regionName(group, region), selected === region, (chip) => {
        const next = selected === region ? null : region;
        selected = next;
        for (const item of row.children) item.setAttribute("aria-pressed", item === chip && next ? "true" : "false");
        onSelect(next);
      })
    )
  );
  return row;
}

const editorState = (exercise) => ({
  group: exercise.muscle_group,
  region: regionOf(exercise),
  secondary: new Map(secondaryOf(exercise).map((target) => target.split(".")).map(([group, region]) => [group, region || null]))
});

export function muscleEditor(exercise, onChange) {
  let state = editorState(exercise);
  const node = el("div", { class: "muscle-editor" });
  const emit = () =>
    onChange({
      muscle_group: state.group,
      region: state.region,
      secondary: state.secondary.size ? [...state.secondary].map(([group, region]) => (region ? `${group}.${region}` : group)).join(",") : null
    });
  const paint = () => {
    clear(node);
    node.append(
      el(
        "select",
        {
          "aria-label": t("muscleGroup"),
          onchange: (event) => {
            state.group = event.target.value;
            if (!(MUSCLE_REGIONS[state.group] || []).includes(state.region)) state.region = null;
            for (const group of [...state.secondary.keys()]) if (!SYNERGISTS[state.group].includes(group)) state.secondary.delete(group);
            emit();
            paint();
          }
        },
        MUSCLE_GROUPS.map((item) => el("option", { value: item, text: muscleGroupName(item), selected: item === state.group }))
      )
    );
    if (MUSCLE_REGIONS[state.group]) {
      node.append(
        el("span", { class: "tiny", text: t("muscleRegion") }),
        regionChips(state.group, state.region, (region) => {
          state.region = region;
          emit();
        })
      );
    }
    const refinements = el("div", { class: "muscle-refine" });
    const paintRefinements = () => {
      clear(refinements);
      for (const group of MUSCLE_GROUPS) {
        if (!state.secondary.has(group) || !MUSCLE_REGIONS[group]) continue;
        refinements.append(
          el("div", { class: "muscle-refine-row" }, [
            el("span", { class: "tiny", text: muscleGroupName(group) }),
            regionChips(group, state.secondary.get(group), (region) => {
              state.secondary.set(group, region);
              emit();
            })
          ])
        );
      }
    };
    const synergists = MUSCLE_GROUPS.filter((group) => SYNERGISTS[state.group].includes(group));
    if (synergists.length === 0) return;
    node.append(
      el("span", { class: "tiny", text: t("alsoWorks") }),
      el(
        "div",
        { class: "chips wrap" },
        synergists.map((group) =>
          toggleChip(muscleGroupName(group), state.secondary.has(group), (chip) => {
            const active = !state.secondary.has(group);
            if (active) state.secondary.set(group, null);
            else state.secondary.delete(group);
            chip.setAttribute("aria-pressed", active ? "true" : "false");
            paintRefinements();
            emit();
          })
        )
      ),
      refinements
    );
    paintRefinements();
  };
  paint();
  node.show = (next) => {
    state = editorState(next);
    paint();
  };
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
    })
  ], () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== exercise.name) updateExercise(exercise.id, { name: trimmed });
    onChange(false);
  });
}
