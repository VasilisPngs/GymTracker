import { el, guarded, icon, iconButton, moreButton } from "../dom.js";
import { popMenu, confirmDialog, promptDialog } from "../dialogs.js";
import { stepper, chipStrip, filterChip, setIndex, swipeAction, sortable, formatDuration, emptyState, snackbar, pageHead, setFab } from "../ui.js";
import { t, tc, tn, sentences } from "../i18n.js";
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
  discardWorkout,
  restoreRow
} from "../store.js";
import { startRest, stopRest, stopRestForSet, stopRestForExercise, restoreRest, warmAudio } from "../timer.js";
import { restButton } from "./cards.js";
import { pickExercise } from "./picker.js";
import { currentRoute, navigate } from "../router.js";
import { watchBars } from "../shell.js";
import { readLocal, writeLocal } from "../storage.js";

const barActions = document.getElementById("bar-actions");

const PROGRAM_KEY = "gymtracker.program";

let clock = 0;
let resumeClock = null;

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") resumeClock?.();
  else clearTimeout(clock);
});

function selectedProgram() {
  const list = programs();
  return list.find((row) => row.id === readLocal(PROGRAM_KEY)) || list[0] || null;
}

const newProgram = guarded(async () => {
  const title = await promptDialog(t("newProgram"), "", { label: t("namePlaceholder"), action: t("add"), required: true });
  if (!title) return;
  const row = await createProgram(title);
  writeLocal(PROGRAM_KEY, row.id);
  navigate("/");
});

const begin = guarded(async (programId) => {
  await startWorkout(programId);
  navigate("/");
});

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
    iconButton("close", t("removeNamed", { name: owner.name }), guarded(async () => {
      await removeFromProgram(item.id);
      snackbar(t("exerciseRemoved"), t("undo"), () => restoreRow("program_exercises", item.id));
    }))
  ]);
}

function renderPrograms(container) {
  const list = programs();
  const active = selectedProgram();
  container.dataset.title = "GymTracker";
  container.append(pageHead("GymTracker"));
  if (!active) {
    const state = emptyState(
      "dumbbell",
      t("noPrograms"),
      null,
      el("div", { class: "empty-actions" }, [
        el("button", { class: "btn medium", type: "button", text: t("newProgram"), onclick: newProgram }),
        el("button", { class: "btn tonal medium", type: "button", text: t("startEmpty"), onclick: () => begin(null) })
      ])
    );
    state.classList.add("page");
    container.append(state);
    return;
  }
  barActions.append(
    iconButton("add", t("newProgram"), newProgram),
    moreButton(t("moreOptions"), (event) => programMenu(active, event.currentTarget))
  );
  if (list.length > 1) container.append(el("div", { class: "list-bar program-chips" }, programChips(list, active)));
  const items = programItems(active.id);
  const taken = new Set(items.map((item) => item.exercise_id));
  if (items.length > 0) setFab({ icon: "play", label: t("startWorkout"), extended: true, onClick: () => begin(active.id) });
  const add = el("button", { class: "list-item action", type: "button", onclick: () => pickExercise(t("addExercise"), (id) => addToProgram(active.id, id), taken) }, [icon("add"), t("addExercise")]);
  const detail = el("section", { class: "group" }, [
    el("h2", { class: list.length > 1 ? "pane-title" : null, text: active.title }),
    sortable(el("div", { class: "list" }, [...items.map((item) => programRow(item, items.length)), add]), (ids) => setProgramOrder(active.id, ids))
  ]);
  const emptyAction = el("div", { class: "actions" }, el("button", { class: "btn tonal wide", type: "button", text: t("startEmpty"), onclick: () => begin(null) }));
  if (list.length > 1) {
    const programsPane = el("section", { class: "group pane-fixed programs-pane" }, [
      el("h2", { text: t("programsTitle") }),
      el(
        "div",
        { class: "list" },
        list.map((row) =>
          el(
            "button",
            {
              class: row.id === active.id ? "list-item action selected" : "list-item action",
              type: "button",
              ariaCurrent: row.id === active.id ? "true" : null,
              onclick: () => {
                if (row.id === active.id) return;
                writeLocal(PROGRAM_KEY, row.id);
                navigate("/");
              }
            },
            el("span", { class: "grow" }, [el("div", { text: row.title }), el("div", { class: "supporting", text: tn(programItems(row.id).length, "exercise") })])
          )
        )
      )
    ]);
    container.append(el("div", { class: "panes" }, [programsPane, el("div", { class: "pane-main" }, [detail, emptyAction])]));
    return;
  }
  container.append(detail, emptyAction);
}

function loggedRow(owner, set, index, onProgress) {
  let dropped = false;
  const dropSet = async () => {
    if (dropped) return false;
    dropped = true;
    const stoppedRest = stopRestForSet(set.id);
    await deleteWorkoutSet(set.id);
    snackbar(t("setDeleted"), t("undo"), async () => {
      if (stoppedRest) warmAudio();
      if ((await restoreRow("workout_sets", set.id)) && stoppedRest) restoreRest(stoppedRest);
    });
  };
  let toggling = false;
  const grid = el("div", { class: set.done_at ? "set-grid done" : "set-grid" }, [
    setIndex(index, dropSet),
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
          if (toggling) return;
          toggling = true;
          warmAudio();
          const check = event.currentTarget;
          try {
            const done = await toggleWorkoutSet(set.id);
            check.classList.toggle("on", done);
            check.ariaPressed = String(done);
            grid.classList.toggle("done", done);
            onProgress();
            if (done) startRest(exercise(owner.id) || owner, set.id);
            else stopRestForSet(set.id);
          } finally {
            toggling = false;
          }
        }
      },
      icon("check")
    )
  ]);
  return swipeAction(grid, "trash", dropSet);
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
          if (!ticked || (await confirmDialog(t("removeFromWorkout"), owner.name, t("remove")))) {
            stopRestForExercise(owner.id);
            removeFromWorkout(item.id);
          }
        }
      }
    ]
  ].filter(Boolean));
}

function itemBlock(item, index, total, onProgress) {
  const owner = exercise(item.exercise_id);
  const sets = workoutSets(item.id);
  const card = el("div", { class: "exercise-card" });
  if (owner.settings) card.append(el("p", { class: "set-note", text: owner.settings }));
  if (owner.notes) card.append(el("p", { class: "set-note", text: owner.notes }));
  if (sets.length) {
    card.append(el("div", { class: "set-grid header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") }), el("span")]));
  }
  sets.forEach((set, position) => card.append(loggedRow(owner, set, position, onProgress)));
  card.append(
    el("div", { class: "exercise-foot" }, [
      el("button", { class: "btn tonal grow", type: "button", onclick: () => addWorkoutSet(item.id) }, [icon("add"), t("addSet")]),
      restButton(owner),
      moreButton(t("moreFor", { name: owner.name }), (event) => itemMenu(item, owner, index, total, event.currentTarget))
    ])
  );
  return el("section", { class: "group" }, [el("h2", { text: `${owner.name} (${groupName(owner.muscle_group)})` }), card]);
}

const finish = guarded(async (row) => {
  const all = workoutItems(row.id).flatMap((item) => workoutSets(item.id));
  const done = all.filter((set) => set.done_at).length;
  if (done === 0) {
    if (await confirmDialog(t("discardWorkout"), t("nothingTicked"), t("discard"))) {
      await discardWorkout(row.id);
      stopRest();
    }
    return;
  }
  const unticked = all.length - done;
  const body = sentences([unticked ? tc(unticked, "finishUnticked") : "", t("finishWorkoutBody")]);
  if (!(await confirmDialog(t("finishWorkout"), body, t("finishAction")))) return;
  const result = await finishWorkout(row.id);
  if (result) stopRest();
  if (result === "finished") snackbar(t("workoutFinished"));
});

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

function setProgress(workoutId) {
  const all = workoutItems(workoutId).flatMap((item) => workoutSets(item.id));
  if (all.length === 0) return "";
  const done = all.filter((set) => set.done_at).length;
  return `${done}/${all.length} ${t("statSets").toLocaleLowerCase("el-GR")}`;
}

function renderActive(container, row) {
  const items = workoutItems(row.id);
  barActions.append(
    el("button", { class: "btn", type: "button", text: t("finishShort"), onclick: () => finish(row) }),
    moreButton(t("moreOptions"), (event) => workoutMenu(row, event.currentTarget))
  );
  container.dataset.title = row.title || t("workoutTitle");
  clearTimeout(clock);
  resumeClock = null;
  const paintSubtitle = () => {
    const elapsed = Math.max(0, Date.now() - row.started_at);
    const progress = setProgress(row.id);
    container.dataset.subtitle = [formatDuration(Math.floor(elapsed / 1000)), progress].filter(Boolean).join(" · ");
    watchBars();
    return elapsed;
  };
  if (items.length) {
    const tick = () => {
      clearTimeout(clock);
      if (currentRoute().name !== "workout" || activeWorkout()?.id !== row.id) {
        resumeClock = null;
        return;
      }
      const elapsed = paintSubtitle();
      if (document.visibilityState !== "visible") return;
      clock = setTimeout(tick, 1000 - (elapsed % 1000));
    };
    resumeClock = tick;
    tick();
  }
  if (items.length > 1) container.append(el("div", { class: "card-grid" }, items.map((item, index) => itemBlock(item, index, items.length, paintSubtitle))));
  else if (items.length === 1) container.append(itemBlock(items[0], 0, 1, paintSubtitle));
  container.append(el("button", { class: "list-item action add-row", type: "button", onclick: () => pickExercise(t("addExercise"), (id) => addToWorkout(row.id, id), new Set(items.map((item) => item.exercise_id))) }, [icon("add"), t("addExercise")]));
}

export function renderWorkout(container) {
  const row = activeWorkout();
  if (row) {
    renderActive(container, row);
  } else {
    clearTimeout(clock);
    resumeClock = null;
    renderPrograms(container);
  }
}
