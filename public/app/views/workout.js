import { el, icon, stepper, popMenu, confirmAction, promptSheet, edgeFade, swipeAction, sortable, formatDuration, emptyState, toast, editMode, setEditMode, editHide } from "../dom.js";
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
  setsLeft,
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
import { startRest, stopRest } from "../timer.js";
import { editRest } from "./cards.js";
import { pickExercise } from "./picker.js";
import { navigate } from "../router.js";
import { watchBars } from "../shell.js";

const barActions = document.getElementById("bar-actions");

const PROGRAM_KEY = "gymtracker.program";

let clock = 0;

function storedProgram() {
  try {
    return localStorage.getItem(PROGRAM_KEY);
  } catch {
    return null;
  }
}

function rememberProgram(id) {
  try {
    localStorage.setItem(PROGRAM_KEY, id);
  } catch {}
}

function selectedProgram() {
  const list = programs();
  return list.find((row) => row.id === storedProgram()) || list[0] || null;
}

async function newProgram() {
  const title = await promptSheet(t("newProgram"), "", { placeholder: t("namePlaceholder"), required: true });
  if (!title) return;
  const row = await createProgram(title);
  rememberProgram(row.id);
  navigate("/");
}

async function begin(programId) {
  await startWorkout(programId);
  navigate("/");
}

function programChips(list, active) {
  const strip = el(
    "div",
    { class: "chips" },
    list.map((row) =>
      el("button", {
        class: row.id === active.id ? "chip on" : "chip",
        type: "button",
        text: row.title,
        onclick: () => {
          rememberProgram(row.id);
          navigate("/");
        }
      })
    )
  );
  requestAnimationFrame(() => {
    const pressed = strip.querySelector(".chip.on");
    if (!pressed) return;
    const over = pressed.getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (over > 0) strip.scrollLeft += over + 32;
  });
  return edgeFade(strip);
}

function programMenu(row, anchor, onEdit) {
  const list = programs();
  const index = list.findIndex((item) => item.id === row.id);
  popMenu(anchor, [
    programItems(row.id).length ? [{ icon: "grip", label: t("editList"), onSelect: onEdit }] : null,
    [
      {
        icon: "pencil",
        label: t("rename"),
        onSelect: async () => {
          const title = await promptSheet(t("rename"), row.title, { placeholder: t("namePlaceholder"), required: true });
          if (title) renameProgram(row.id, title);
        }
      }
    ],
    list.length > 1
      ? [
          { icon: "arrowLeft", label: t("moveLeft"), disabled: index <= 0, onSelect: () => moveProgram(row.id, -1) },
          { icon: "arrowRight", label: t("moveRight"), disabled: index >= list.length - 1, onSelect: () => moveProgram(row.id, 1) }
        ]
      : null,
    [
      {
        icon: "trash",
        label: t("deleteProgram"),
        danger: true,
        onSelect: async () => {
          if (await confirmAction(anchor, t("deleteProgram"), t("deleteProgramBody"), t("delete"))) deleteProgram(row.id);
        }
      }
    ]
  ].filter(Boolean));
}

function programRow(item) {
  const owner = exercise(item.exercise_id);
  const detail = groupName(owner.muscle_group);
  const content = el("div", { class: "list-item" }, [
    el("button", { class: "edit-remove", type: "button", onclick: () => row.reveal() }),
    el("span", { class: "grow" }, [el("div", { text: owner.name }), el("div", { class: "tiny", text: detail })]),
    el("span", { class: "drag-handle" }, icon("grip"))
  ]);
  const row = swipeAction(content, t("remove"), () => removeFromProgram(item.id));
  row.dataset.key = item.id;
  return row;
}

function renderPrograms(container) {
  const list = programs();
  const active = selectedProgram();
  container.append(el("h1", { text: t("workoutTitle") }));
  const edit = (on) => {
    setEditMode(container, on);
    if (on) barActions.replaceChildren(el("button", { class: "bar-btn primary", type: "button", onclick: () => edit(false) }, icon("check")));
    else {
      barActions.replaceChildren(
        ...(active ? [el("button", { class: "bar-btn", type: "button", onclick: (event) => programMenu(active, event.currentTarget, () => edit(true)) }, icon("more"))] : []),
        el("button", { class: "bar-btn", type: "button", onclick: newProgram }, icon("plus"))
      );
    }
    watchBars();
  };
  const empty = editHide(el("button", { class: "btn", type: "button", text: t("startEmpty"), onclick: () => begin(null) }));
  if (!active) {
    edit(false);
    const state = emptyState("dumbbell", t("noPrograms"), t("noProgramsHint"), el("button", { class: "btn primary", type: "button", text: t("newProgram"), onclick: newProgram }));
    state.classList.add("page");
    container.append(state, empty);
    return;
  }
  if (list.length > 1) container.append(el("div", { class: "list-bar" }, programChips(list, active)));
  const items = programItems(active.id);
  const taken = new Set(items.map((item) => item.exercise_id));
  container.append(
    el("section", { class: "group" }, [
      list.length > 1 ? null : el("h2", { class: "prominent", text: active.title }),
      el("div", { class: "card flush" }, items.length ? sortable(el("div", { class: "list editable" }, items.map(programRow)), (ids) => setProgramOrder(active.id, ids)) : emptyState("dumbbell", t("noExercises"), t("programEmpty")))
    ]),
    editHide(el("section", { class: "group" }, el("div", { class: "card flush" }, el("button", { class: "list-action", type: "button", text: t("addExercise"), onclick: () => pickExercise(t("addExercise"), (id) => addToProgram(active.id, id), taken) })))),
    editHide(el("button", { class: "btn primary", type: "button", text: t("startWorkout"), disabled: items.length === 0, onclick: () => begin(active.id) })),
    empty
  );
  edit(editMode() && items.length > 0);
}

function setMenu(set, anchor) {
  popMenu(anchor, [[{ icon: "trash", label: t("deleteSet"), danger: true, onSelect: () => deleteWorkoutSet(set.id) }]]);
}

function loggedRow(item, owner, set, index) {
  const grid = el("div", { class: set.done_at ? "set-grid done" : "set-grid" }, [
    matchMedia("(pointer: coarse)").matches
      ? el("span", { class: "set-index", text: String(index + 1) })
      : el("button", { class: "set-index", type: "button", text: String(index + 1), onclick: (event) => setMenu(set, event.currentTarget) }),
    stepper(set.weight_kg, 2.5, 0, (value) => updateWorkoutSet(set.id, { weight_kg: value }), { decimal: true }),
    stepper(set.reps, 1, 0, (value) => updateWorkoutSet(set.id, { reps: value })),
    el(
      "button",
      {
        class: set.done_at ? "check on" : "check",
        type: "button",
        onclick: async () => {
          if ((await toggleWorkoutSet(set.id)) && setsLeft(item.workout_id)) startRest(owner.rest_seconds, owner.name);
        }
      },
      icon("check")
    )
  ]);
  return swipeAction(grid, t("delete"), () => deleteWorkoutSet(set.id));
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
        danger: true,
        onSelect: async () => {
          if (!ticked || (await confirmAction(anchor, t("removeFromWorkout"), owner.name, t("remove")))) removeFromWorkout(item.id);
        }
      }
    ]
  ].filter(Boolean));
}

function itemBlock(item, index, total) {
  const owner = exercise(item.exercise_id);
  const sets = workoutSets(item.id);
  const card = el("div", { class: "card flush" });
  if (owner.settings) card.append(el("p", { class: "set-note tiny", text: owner.settings }));
  if (sets.length) {
    card.append(el("div", { class: "set-grid header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") }), el("span")]));
  }
  sets.forEach((set, position) => card.append(loggedRow(item, owner, set, position)));
  card.append(
    el("div", { class: "exercise-foot" }, [
      el("button", { class: "btn small grow", type: "button", onclick: () => addWorkoutSet(item.id) }, [icon("plus"), t("addSet")]),
      el("button", { class: "btn small", type: "button", onclick: () => editRest(owner) }, [
        icon("timer"),
        el("span", { class: "num", text: owner.rest_seconds ? formatDuration(owner.rest_seconds) : t("restOff") })
      ]),
      el("button", { class: "btn small", type: "button", onclick: (event) => itemMenu(item, owner, index, total, event.currentTarget) }, icon("more"))
    ])
  );
  return el("section", { class: "group" }, [el("h2", { text: owner.name }), card]);
}

async function finish(row, anchor) {
  const ticked = workoutItems(row.id).some((item) => workoutSets(item.id).some((set) => set.done_at));
  if (!ticked) {
    if (await confirmAction(anchor, t("discardWorkout"), t("nothingTicked"), t("discard"))) {
      await discardWorkout(row.id);
      stopRest();
    }
    return;
  }
  if (!(await confirmAction(anchor, t("finishWorkout"), t("finishWorkoutBody"), t("finishAction"), false))) return;
  await finishWorkout(row.id);
  stopRest();
  toast(t("workoutFinished"));
}

function workoutMenu(row, anchor) {
  popMenu(anchor, [
    [
      {
        icon: "trash",
        label: t("discardWorkout"),
        danger: true,
        onSelect: async () => {
          if (!(await confirmAction(anchor, t("discardWorkout"), t("discardWorkoutBody"), t("discard")))) return;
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
    el("button", { class: "bar-btn", type: "button", onclick: (event) => workoutMenu(row, event.currentTarget) }, icon("more")),
    el("button", { class: "bar-btn primary label", type: "button", text: t("finishShort"), onclick: (event) => finish(row, event.currentTarget) })
  );
  const heading = [el("h1", { text: row.title || t("workoutTitle") })];
  clearTimeout(clock);
  if (items.length) {
    const timer = el("span", { class: "num", "data-bar-subtitle": "" });
    const tick = () => {
      const elapsed = Date.now() - row.started_at;
      timer.textContent = formatDuration(Math.floor(elapsed / 1000));
      clock = setTimeout(() => {
        if (!timer.isConnected) return;
        tick();
        watchBars();
      }, 1000 - (elapsed % 1000));
    };
    tick();
    heading.push(el("div", { class: "tiny" }, timer));
  }
  container.append(el("div", { class: "large-title" }, heading));
  const add = el("button", { class: "list-action", type: "button", text: t("addExercise"), onclick: () => pickExercise(t("addExercise"), (id) => addToWorkout(row.id, id), new Set(items.map((item) => item.exercise_id))) });
  items.forEach((item, index) => container.append(itemBlock(item, index, items.length)));
  if (items.length === 0) container.append(el("div", { class: "card flush" }, emptyState("dumbbell", t("noExercises"), t("workoutEmpty"))));
  container.append(el("div", { class: "card flush" }, add));
}

export function renderWorkout(container) {
  const row = activeWorkout();
  if (row) renderActive(container, row);
  else renderPrograms(container);
}
