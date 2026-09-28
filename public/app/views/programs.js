import { el, icon, stepper, openSheet, confirmSheet, promptSheet, cancelButton, moveRow, toast, edgeFade, formatDuration } from "../dom.js";
import { t, exerciseMuscleName, relativeDay, tn } from "../i18n.js";
import {
  byId,
  storeEvents,
  programsSorted,
  lastTrained,
  programExercises,
  createProgram,
  updateProgram,
  deleteProgram,
  moveProgram,
  addProgramExercise,
  updateProgramExercise,
  removeProgramExercise,
  replaceProgramExercise,
  moveProgramExercise,
  startWorkoutFromProgram,
  startEmptyWorkout
} from "../store.js";
import { openExercisePicker } from "./picker.js";
import { shareLink } from "../share.js";
import { navigate } from "../router.js";
import { unit, toUnit, fromUnit, weightStep, formatWeight } from "../units.js";

function programSummary(program) {
  const items = programExercises(program.id);
  const sets = items.reduce((total, item) => total + (item.target_sets || 0), 0);
  return { exercises: items.length, sets };
}

function planText(item) {
  const parts = [];
  if (item.target_sets && item.target_reps) parts.push(`${item.target_sets} × ${item.target_reps}`);
  else if (item.target_sets) parts.push(tn(item.target_sets, "set"));
  if (item.target_weight_kg) parts.push(formatWeight(item.target_weight_kg));
  if (item.rest_seconds) parts.push(formatDuration(item.rest_seconds));
  return parts.join(" · ");
}

async function startProgram(programId) {
  const workout = await startWorkoutFromProgram(programId);
  if (workout) navigate(`/workout/${workout.id}`);
}

async function startEmpty() {
  const workout = await startEmptyWorkout();
  navigate(`/workout/${workout.id}`);
}

async function openProgramCreator() {
  const name = await promptSheet(t("newProgram"), "", t("create"), { placeholder: t("programNamePlaceholder") });
  if (name === null) return;
  if (!name) return toast(t("nameRequired"));
  const program = await createProgram(name);
  rememberActive(program.id);
  storeEvents.dispatchEvent(new CustomEvent("changed"));
}

function field(label, control) {
  return el("label", { class: "field" }, [el("span", { class: "tiny", text: label }), control]);
}

function programRow(item) {
  const exercise = byId("exercises", item.exercise_id);
  if (!exercise) return null;
  return el("button", { class: "list-item", type: "button", onclick: () => openProgramExerciseSheet(item) }, [
    el("span", { class: "grow" }, [
      el("div", { text: exercise.name }),
      el("div", { class: "tiny", text: [exerciseMuscleName(exercise), planText(item)].filter(Boolean).join(" · ") }),
      item.notes ? el("div", { class: "tiny soft", text: item.notes }) : null
    ]),
    icon("chevron")
  ]);
}

function openProgramExerciseSheet(item) {
  const exercise = byId("exercises", item.exercise_id);
  if (!exercise) return;
  const siblings = programExercises(item.program_id);
  openSheet((close) => [
    el("div", { class: "sheet-head" }, [el("h2", { text: exercise.name }), el("p", { class: "muted", text: exerciseMuscleName(exercise) })]),
    el("div", { class: "program-fields" }, [
      field(t("colSets"), stepper(item.target_sets, 1, 0, (value) => updateProgramExercise(item.id, { target_sets: value }))),
      field(t("colTargetReps"), stepper(item.target_reps, 1, 0, (value) => updateProgramExercise(item.id, { target_reps: value }))),
      field(t("colWeight", { unit: unit() }), stepper(toUnit(item.target_weight_kg), weightStep(), 0, (value) => updateProgramExercise(item.id, { target_weight_kg: fromUnit(value) }), { decimal: true })),
      field(t("colRest"), stepper(item.rest_seconds, 15, 0, (value) => updateProgramExercise(item.id, { rest_seconds: value }), { duration: true }))
    ]),
    el("input", {
      type: "text",
      placeholder: t("setupPlaceholder"),
      value: item.notes || "",
      onchange: (event) => updateProgramExercise(item.id, { notes: event.target.value.trim() || null })
    }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("replaceExercise"),
      onclick: () => {
        close();
        openExercisePicker((exerciseId) => replaceProgramExercise(item.id, exerciseId), t("replaceExercise"));
      }
    }),
    moveRow(
      siblings.findIndex((row) => row.id === item.id),
      siblings.length,
      [t("moveUp"), t("moveDown")],
      (direction) => {
        moveProgramExercise(item.id, direction);
        close();
      }
    ),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("remove"),
      onclick: () => {
        removeProgramExercise(item.id);
        close();
      }
    }),
    cancelButton(close, t("done"))
  ]);
}

const ACTIVE_KEY = "gymtracker.program";

function storedActive() {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function rememberActive(id) {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {}
}

function activeProgram() {
  const all = programsSorted();
  if (all.length === 0) return null;
  const stored = storedActive();
  return all.find((program) => program.id === stored) || all[0];
}

function programChips(active, onSelect) {
  const strip = el("div", { class: "chips", role: "group", "aria-label": t("programs") });
  for (const program of programsSorted()) {
    strip.append(
      el("button", {
        class: "chip",
        type: "button",
        text: program.title,
        "aria-pressed": program.id === active.id ? "true" : "false",
        onclick: () => onSelect(program.id)
      })
    );
  }
  strip.append(el("button", { class: "chip", type: "button", "aria-label": t("newProgram"), onclick: openProgramCreator }, icon("plus")));
  requestAnimationFrame(() => {
    const chip = strip.querySelector('[aria-pressed="true"]');
    if (!chip) return;
    const over = chip.getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (over > 0) strip.scrollLeft += over + 32;
  });
  return edgeFade(strip);
}

export function renderPrograms(container, repaint) {
  const active = activeProgram();

  if (!active) {
    container.append(el("div", { class: "page-head" }, [el("h1", { text: t("programs") })]));
    container.append(el("button", { class: "btn primary block", type: "button", text: t("startEmpty"), onclick: startEmpty }));
    container.append(el("button", { class: "btn block", type: "button", onclick: openProgramCreator }, [icon("plus"), t("newProgram")]));
    return;
  }

  container.append(
    el("div", { class: "list-bar" }, [
      programChips(active, (id) => {
        rememberActive(id);
        repaint();
      })
    ])
  );

  const items = programExercises(active.id);
  const totals = programSummary(active);
  const trained = lastTrained(active.id);

  container.append(
    el("div", { class: "page-head" }, [
      el("div", { class: "grow" }, [
        el("h1", { text: active.title }),
        el("div", {
          class: "tiny",
          text: [tn(totals.exercises, "exercise"), tn(totals.sets, "set"), trained ? relativeDay(trained) : null].filter(Boolean).join(" · ")
        })
      ]),
      el("button", {
        class: "btn small ghost",
        type: "button",
        "aria-label": t("programOptions"),
        onclick: () => openProgramMenu(active)
      }, icon("more"))
    ])
  );

  container.append(
    el("button", {
      class: "btn primary block",
      type: "button",
      text: t("startNow"),
      disabled: items.length === 0,
      onclick: () => startProgram(active.id)
    })
  );

  container.append(el("button", { class: "btn block", type: "button", text: t("startEmpty"), onclick: startEmpty }));

  const list = el("div", { class: "list" });
  if (items.length === 0) list.append(el("div", { class: "empty", text: t("programEmpty") }));
  for (const item of items) {
    const row = programRow(item);
    if (row) list.append(row);
  }
  list.append(
    el("button", {
      class: "list-action",
      type: "button",
      onclick: () => openExercisePicker((exerciseId) => addProgramExercise(active.id, exerciseId))
    }, [icon("plus"), t("addExercise")])
  );
  container.append(el("div", { class: "card flush" }, [list]));
}

async function share(programs) {
  try {
    const outcome = await shareLink(programs);
    if (outcome === "copied") toast(t("linkCopied"));
  } catch {
    toast(t("shareFailed"));
  }
}

function openProgramMenu(program) {
  const programs = programsSorted();
  openSheet((close) => [
    el("h2", { text: program.title }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("rename"),
      onclick: async () => {
        close();
        const name = await promptSheet(t("rename"), program.title, t("save"), { placeholder: t("programNamePlaceholder") });
        if (name) updateProgram(program.id, { title: name });
      }
    }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("shareProgram"),
      disabled: programExercises(program.id).length === 0,
      onclick: () => {
        close();
        share([program]);
      }
    }),
    programs.length > 1
      ? el("button", {
          class: "btn block",
          type: "button",
          text: t("shareAllPrograms"),
          onclick: () => {
            close();
            share(programs);
          }
        })
      : null,
    moveRow(
      programs.findIndex((row) => row.id === program.id),
      programs.length,
      [t("moveEarlier"), t("moveLater")],
      (direction) => {
        moveProgram(program.id, direction);
        close();
      }
    ),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("deleteProgram"),
      onclick: async () => {
        close();
        const confirmed = await confirmSheet(t("deleteProgram"), t("deleteProgramBody", { name: program.title }), t("delete"));
        if (confirmed) await deleteProgram(program.id);
      }
    }),
    cancelButton(close)
  ]);
}
