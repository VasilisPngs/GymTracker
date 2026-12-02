import { el, icon, iconButton, moreButton, stepper, popMenu, confirmDialog, promptDialog, chipStrip, filterChip, setIndex, swipeAction, sortable, formatDuration, emptyState, snackbar } from "../dom.js";
import { t } from "../i18n.js";
import {
  groupName,
  exercise,
  programs,
  programItems,
  createProgram,
  renameProgram,
  deleteProgram,
  moveProgram,
  addToProgram,
  removeFromProgram,
  setProgramOrder,
  activeWorkout,
  startWorkout,
  workoutItems,
  workoutSets,
  addToWorkout,
  removeFromWorkout,
  moveWorkoutItem,
  addWorkoutSet,
  updateWorkoutSet,
  deleteWorkoutSet,
  toggleWorkoutSet,
  finishWorkout,
  discardWorkout
} from "../store.js";
import { startRest, stopRest, warmAudio } from "../timer.js";
import { restButton } from "./cards.js";
import { pickExercise } from "./picker.js";
import { currentRoute, navigate } from "../router.js";
import { watchBars } from "../shell.js";
import { readLocal, writeLocal } from "../db.js";

const barActions = document.getElementById("bar-actions");

const PROGRAM_KEY = "gymtracker.program";

let clock = 0;

function selectedProgram() {
  const list = programs();
  return list.find((row) => row.id === readLocal(PROGRAM_KEY)) || list[0] || null;
}

async function newProgram() {
  const title = await promptDialog(t("newProgram"), "", { label: t("namePlaceholder"), action: t("add"), required: true });
  if (!title) return;
  const row = await createProgram(title);
  writeLocal(PROGRAM_KEY, row.id);
  navigate("/");
}

async function begin(programId) {
  await startWorkout(programId);
  navigate("/");
}

function programChips(list, active) {
  return chipStrip(
    list.map((row) =>
      filterChip(row.title, row.id === active.id, () => {
        writeLocal(PROGRAM_KEY, row.id);
        navigate("/");
      })
    )
  );
}

function programMenu(row, anchor) {
  const list = programs();
  const index = list.findIndex((item) => item.id === row.id);
  popMenu(anchor, [
    [
      {
        icon: "pencil",
        label: t("rename"),
        onSelect: async () => {
          const title = await promptDialog(t("rename"), row.title, { label: t("namePlaceholder"), required: true });
          if (title) renameProgram(row.id, title);
        }
      }
    ],
    list.length > 1
      ? [
          { icon: "back", label: t("moveLeft"), disabled: index <= 0, onSelect: () => moveProgram(row.id, -1) },
          { icon: "arrowRight", label: t("moveRight"), disabled: index >= list.length - 1, onSelect: () => moveProgram(row.id, 1) }
        ]
      : null,
    [
      {
        icon: "trash",
        label: t("deleteProgram"),
        onSelect: async () => {
          if (await confirmDialog(t("deleteProgram"), t("deleteProgramBody"), t("delete"))) deleteProgram(row.id);
        }
      }
    ]
  ].filter(Boolean));
}

function programRow(item, count) {
  const owner = exercise(item.exercise_id);
  return el("div", { class: "list-item manage", "data-key": item.id }, [
    count > 1 ? el("button", { class: "drag-handle", type: "button", ariaLabel: t("moveNamed", { name: owner.name }), ariaHasPopup: "menu", ariaExpanded: "false" }, icon("grip")) : null,
    el("span", { class: "grow" }, [el("div", { text: owner.name }), el("div", { class: "supporting", text: groupName(owner.muscle_group) })]),
    iconButton("close", t("removeNamed", { name: owner.name }), () => removeFromProgram(item.id))
  ]);
}

function renderPrograms(container) {
  const list = programs();
  const active = selectedProgram();
  container.dataset.title = t("workoutTitle");
  if (active) barActions.append(moreButton(t("moreOptions"), (event) => programMenu(active, event.currentTarget)));
  barActions.append(iconButton("add", t("newProgram"), newProgram));
  if (!active) {
    const state = emptyState(
      "dumbbell",
      t("noPrograms"),
      t("noProgramsHint"),
      el("div", { class: "empty-actions" }, [
        el("button", { class: "btn", type: "button", text: t("newProgram"), onclick: newProgram }),
        el("button", { class: "btn tonal", type: "button", text: t("startEmpty"), onclick: () => begin(null) })
      ])
    );
    state.classList.add("page");
    container.append(state);
    return;
  }
  if (list.length > 1) container.append(el("div", { class: "list-bar" }, programChips(list, active)));
  const items = programItems(active.id);
  const taken = new Set(items.map((item) => item.exercise_id));
  const add = el("button", { class: "list-item action", type: "button", onclick: () => pickExercise(t("addExercise"), (id) => addToProgram(active.id, id), taken) }, [icon("add"), t("addExercise")]);
  container.append(
    el("section", { class: "group" }, [
      list.length > 1 ? null : el("h2", { text: active.title }),
      items.length ? null : el("div", { class: "exercise-card" }, emptyState("dumbbell", t("noExercises"), t("programEmpty"))),
      sortable(el("div", { class: "list" }, [...items.map((item) => programRow(item, items.length)), add]), (ids) => setProgramOrder(active.id, ids))
    ]),
    el("div", { class: "actions" }, [
      el("button", { class: "btn wide", type: "button", text: t("startWorkout"), disabled: items.length === 0, onclick: () => begin(active.id) }),
      el("button", { class: "btn tonal wide", type: "button", text: t("startEmpty"), onclick: () => begin(null) })
    ])
  );
}

function loggedRow(owner, set, index) {
  const grid = el("div", { class: set.done_at ? "set-grid done" : "set-grid" }, [
    setIndex(index, () => deleteWorkoutSet(set.id)),
    stepper(set.weight_kg, 2.5, 0, (value) => updateWorkoutSet(set.id, { weight_kg: value }), { decimal: true, label: `${t("colWeight")}, ${t("setNumber", { n: index + 1 })}` }),
    stepper(set.reps, 1, 0, (value) => updateWorkoutSet(set.id, { reps: value }), { label: `${t("colReps")}, ${t("setNumber", { n: index + 1 })}` }),
    el(
      "button",
      {
        class: set.done_at ? "check on" : "check",
        type: "button",
        ariaLabel: t("setDone", { n: index + 1 }),
        ariaPressed: String(Boolean(set.done_at)),
        onclick: async (event) => {
          warmAudio();
          const check = event.currentTarget;
          const done = await toggleWorkoutSet(set.id);
          check.classList.toggle("on", done);
          check.ariaPressed = String(done);
          grid.classList.toggle("done", done);
          if (done) startRest(owner);
        }
      },
      icon("check")
    )
  ]);
  return swipeAction(grid, "trash", () => deleteWorkoutSet(set.id));
}

function itemMenu(item, owner, index, total, anchor) {
  const ticked = workoutSets(item.id).some((set) => set.done_at);
  popMenu(anchor, [
    total > 1
      ? [
          { icon: "arrowUp", label: t("moveUp"), disabled: index <= 0, onSelect: () => moveWorkoutItem(item.id, -1) },
          { icon: "arrowDown", label: t("moveDown"), disabled: index >= total - 1, onSelect: () => moveWorkoutItem(item.id, 1) }
        ]
      : null,
    [{ icon: "dumbbell", label: t("exerciseCard"), onSelect: () => navigate(`/workout/exercise/${owner.id}`) }],
    [
      {
        icon: "trash",
        label: t("removeFromWorkout"),
        onSelect: async () => {
          if (!ticked || (await confirmDialog(t("removeFromWorkout"), owner.name, t("remove")))) removeFromWorkout(item.id);
        }
      }
    ]
  ].filter(Boolean));
}

function itemBlock(item, index, total) {
  const owner = exercise(item.exercise_id);
  const sets = workoutSets(item.id);
  const card = el("div", { class: "exercise-card" });
  if (owner.settings) card.append(el("p", { class: "set-note", text: owner.settings }));
  if (sets.length) {
    card.append(el("div", { class: "set-grid header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") }), el("span")]));
  }
  sets.forEach((set, position) => card.append(loggedRow(owner, set, position)));
  card.append(
    el("div", { class: "exercise-foot" }, [
      el("button", { class: "btn tonal grow", type: "button", onclick: () => addWorkoutSet(item.id) }, [icon("add"), t("addSet")]),
      restButton(owner),
      moreButton(t("moreFor", { name: owner.name }), (event) => itemMenu(item, owner, index, total, event.currentTarget))
    ])
  );
  return el("section", { class: "group" }, [el("h2", { text: `${owner.name} (${groupName(owner.muscle_group)})` }), card]);
}

async function finish(row) {
  const ticked = workoutItems(row.id).some((item) => workoutSets(item.id).some((set) => set.done_at));
  if (!ticked) {
    if (await confirmDialog(t("discardWorkout"), t("nothingTicked"), t("discard"))) {
      await discardWorkout(row.id);
      stopRest();
    }
    return;
  }
  if (!(await confirmDialog(t("finishWorkout"), t("finishWorkoutBody"), t("finishAction")))) return;
  await finishWorkout(row.id);
  stopRest();
  snackbar(t("workoutFinished"));
}

function workoutMenu(row, anchor) {
  popMenu(anchor, [
    [
      {
        icon: "trash",
        label: t("discardWorkout"),
        onSelect: async () => {
          if (!(await confirmDialog(t("discardWorkout"), t("discardWorkoutBody"), t("discard")))) return;
          await discardWorkout(row.id);
          stopRest();
        }
      }
    ]
  ]);
}

function renderActive(container, row) {
  const items = workoutItems(row.id);
  barActions.append(
    moreButton(t("moreOptions"), (event) => workoutMenu(row, event.currentTarget)),
    el("button", { class: "btn", type: "button", text: t("finishShort"), onclick: () => finish(row) })
  );
  container.dataset.title = row.title || t("workoutTitle");
  clearTimeout(clock);
  if (items.length) {
    const tick = () => {
      const elapsed = Date.now() - row.started_at;
      container.dataset.subtitle = formatDuration(Math.floor(elapsed / 1000));
      watchBars();
      clock = setTimeout(() => {
        if (currentRoute().name === "workout" && activeWorkout()?.id === row.id) tick();
      }, 1000 - (elapsed % 1000));
    };
    tick();
  }
  items.forEach((item, index) => container.append(itemBlock(item, index, items.length)));
  if (items.length === 0) container.append(el("div", { class: "exercise-card" }, emptyState("dumbbell", t("noExercises"), t("workoutEmpty"))));
  container.append(el("button", { class: "list-item action", type: "button", onclick: () => pickExercise(t("addExercise"), (id) => addToWorkout(row.id, id), new Set(items.map((item) => item.exercise_id))) }, [icon("add"), t("addExercise")]));
}

export function renderWorkout(container) {
  const row = activeWorkout();
  if (row) renderActive(container, row);
  else renderPrograms(container);
}
