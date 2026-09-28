import { el, icon, clear, formatDate, formatDay, formatDuration, formatNumber, stepper, openSheet, confirmSheet, promptSheet, cancelButton, moveRow, toast } from "../dom.js";
import { t, exerciseMuscleName, tn } from "../i18n.js";
import {
  byId,
  now,
  updateWorkout,
  finishWorkout,
  deleteWorkout,
  workoutsSorted,
  workoutExercises,
  updateWorkoutExercise,
  setsOf,
  workingSets,
  summarizeSets,
  addExerciseToWorkout,
  removeWorkoutExercise,
  replaceWorkoutExercise,
  moveWorkoutExercise,
  addSet,
  updateSet,
  deleteSet,
  lastPerformance
} from "../store.js";
import { startRest, stopRest, keepAwake } from "../timer.js";
import { openExercisePicker } from "./picker.js";
import { renderPrograms } from "./programs.js";
import { typeOf, fieldsFor, setLabel, describeSets } from "../types.js";
import { navigate } from "../router.js";

const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;

const editing = new Set();
let shownWorkout = null;
let clock = null;

const resumable = (workout) => (workout.started_at || 0) >= now() - RESUME_WINDOW_MS;
const repaint = () => navigate(location.pathname);

function openWorkout() {
  return workoutsSorted().find((workout) => !workout.finished_at && resumable(workout)) || null;
}

function lastActivity(workout) {
  let last = 0;
  for (const link of workoutExercises(workout.id)) {
    for (const set of setsOf(link.id)) if (set.completed_at > last) last = set.completed_at;
  }
  return last || workout.started_at || now();
}

function fieldStepper(field, row, commit) {
  return stepper(field.read(row[field.column]), field.step(), field.min, (value) => commit({ [field.column]: field.write(value) }), field.options);
}

function setRow(set, index, rest, type) {
  const classes = ["set-grid"];
  if (set.completed_at) classes.push("done");
  if (set.is_warmup) classes.push("warmup");
  return el("div", { class: classes.join(" ") }, [
    el("button", {
      class: "set-index",
      type: "button",
      text: set.is_warmup ? t("warmupMark") : String(index + 1),
      title: t("setOptions"),
      onclick: () => openSetMenu(set)
    }),
    ...fieldsFor(type).map((field) => fieldStepper(field, set, (patch) => updateSet(set.id, patch))),
    el("button", {
      class: "check",
      type: "button",
      "aria-pressed": set.completed_at ? "true" : "false",
      "aria-label": t("ariaCompleteSet"),
      onclick: () => {
        const completing = !set.completed_at;
        updateSet(set.id, { completed_at: completing ? now() : null });
        if (completing && !set.is_warmup) startRest(rest);
      }
    }, icon("check"))
  ]);
}

function restRow(seconds, title, onCommit, extra) {
  return el(
    "button",
    {
      class: extra ? `rest-row ${extra}` : "rest-row",
      type: "button",
      "aria-label": title,
      onclick: () =>
        openSheet((close) => [
          el("h2", { text: title }),
          el("label", { class: "field" }, [el("span", { class: "tiny", text: t("colRest") }), stepper(seconds, 15, 0, onCommit, { duration: true })]),
          cancelButton(close, t("done"))
        ])
    },
    el(
      "span",
      { class: "rest-track" },
      el("span", { class: "rest-pill" }, [
        icon(seconds ? "timer" : "plus"),
        el("span", { class: "num", text: seconds ? formatDuration(seconds) : t("addRest") })
      ])
    )
  );
}

function openSetMenu(set) {
  openSheet((close) => [
    el("h2", { text: t("setOptions") }),
    el("button", {
      class: "btn block",
      type: "button",
      text: set.is_warmup ? t("markWorking") : t("markWarmup"),
      onclick: () => {
        updateSet(set.id, { is_warmup: set.is_warmup ? 0 : 1 });
        close();
      }
    }),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("deleteSet"),
      onclick: () => {
        deleteSet(set.id);
        close();
      }
    }),
    cancelButton(close)
  ]);
}

async function editExerciseNote(link) {
  const note = await promptSheet(link.notes ? t("editNote") : t("addNote"), link.notes || "", t("save"), { placeholder: t("setupPlaceholder") });
  if (note !== null) updateWorkoutExercise(link.id, { notes: note || null });
}

async function editWorkoutNotes(workout) {
  const notes = await promptSheet(t("sessionNotes"), workout.notes || "", t("save"), { multiline: true, placeholder: t("sessionNotes") });
  if (notes !== null) updateWorkout(workout.id, { notes: notes || null });
}


function exerciseBlock(workout, link) {
  const exercise = byId("exercises", link.exercise_id);
  if (!exercise) return null;
  const type = typeOf(exercise);
  const sets = setsOf(link.id);
  const working = sets.filter((set) => !set.is_warmup);
  const summary = summarizeSets(workingSets(link.id), type);
  const previous = lastPerformance(exercise.id, workout.id);

  const block = el("section", { class: "exercise-block" }, [
    el("div", { class: "exercise-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "exercise-title", text: exercise.name }),
        el("div", { class: "tiny" }, [
          el("span", { class: "badge", text: exerciseMuscleName(exercise) }),
          summary.count > 0 ? ` ${tn(summary.count, "set")}` : ` ${t("noWorkingSets")}`
        ])
      ]),
      el("button", {
        class: "btn small ghost",
        type: "button",
        "aria-label": t("ariaExerciseOptions"),
        onclick: () => openExerciseMenu(workout, link, exercise)
      }, icon("more"))
    ])
  ]);

  if (link.notes) {
    block.append(el("button", { class: "exercise-note", type: "button", text: link.notes, onclick: () => editExerciseNote(link) }));
  }

  if (previous) {
    const today = workoutExercises(workout.id)
      .filter((row) => row.exercise_id === exercise.id)
      .flatMap((row) => workingSets(row.id));
    const done = summarizeSets(today, type).volume;
    const before = summarizeSets(previous.sets.slice(0, Math.max(today.length, 1)), type).volume;
    const delta = before > 0 ? ((done - before) / before) * 100 : 0;
    const trend = done > 0 && before > 0;
    block.append(
      el("div", { class: "hint" }, [
        el("span", {}, [
          t("lastSession", { date: formatDate(previous.workout.performed_on), sets: describeSets(previous.sets, type) }),
          trend ? " · " : null,
          trend ? icon(delta >= 0 ? "up" : "down") : null,
          trend ? ` ${formatNumber(Math.abs(delta), 0)}%` : null
        ])
      ])
    );
  }

  if (sets.length > 0) {
    block.append(
      el("div", { class: "set-grid header" }, [
        el("span", { text: t("colSet") }),
        ...fieldsFor(type).map((field) => el("span", { text: field.label() })),
        el("span", { text: "" })
      ])
    );
  }

  let index = 0;
  const lastWorking = working[working.length - 1];
  for (const set of sets.filter((set) => set.is_warmup).concat(working)) {
    const last = set === lastWorking;
    block.append(setRow(set, set.is_warmup ? index : index++, last ? link.rest_after_seconds : set.rest_seconds, type));
    if (!set.is_warmup && !last) {
      block.append(restRow(set.rest_seconds, t("restAfterSet", { n: index }), (value) => updateSet(set.id, { rest_seconds: value })));
    }
  }

  block.append(
    el("div", { class: "exercise-foot" }, [
      el("button", {
        class: "btn small grow",
        type: "button",
        onclick: () => addSet(link.id)
      }, [icon("plus"), t("addSet")]),
      el("button", {
        class: "btn small",
        type: "button",
        onclick: () => addSet(link.id, { is_warmup: 1 })
      }, [icon("plus"), t("addWarmup")])
    ])
  );

  return block;
}

function openExerciseMenu(workout, link, exercise) {
  const links = workoutExercises(workout.id);
  openSheet((close) => [
    el("h2", { text: exercise.name }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("replaceExercise"),
      onclick: () => {
        close();
        openExercisePicker((exerciseId) => replaceWorkoutExercise(link.id, exerciseId), t("replaceExercise"));
      }
    }),
    el("button", {
      class: "btn block",
      type: "button",
      text: link.notes ? t("editNote") : t("addNote"),
      onclick: () => {
        close();
        editExerciseNote(link);
      }
    }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("openExerciseHistory"),
      onclick: () => {
        close();
        navigate(`/exercise/${exercise.id}`);
      }
    }),
    moveRow(
      links.findIndex((row) => row.id === link.id),
      links.length,
      [t("moveUp"), t("moveDown")],
      (direction) => {
        moveWorkoutExercise(link.id, direction);
        close();
      }
    ),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("removeFromWorkout"),
      onclick: async () => {
        close();
        const confirmed = await confirmSheet(t("removeExercise"), t("removeExerciseBody", { name: exercise.name }), t("remove"));
        if (confirmed) removeWorkoutExercise(link.id);
      }
    }),
    cancelButton(close)
  ]);
}

function workoutClock(workout) {
  clearInterval(clock);
  clock = null;
  const running = !workout.finished_at && workout.started_at >= now() - RESUME_WINDOW_MS;
  if (!workout.started_at || (!workout.finished_at && !running)) return null;
  const elapsed = () => formatDuration(((workout.finished_at || now()) - workout.started_at) / 1000);
  const node = el("span", {
    class: running ? "workout-clock running num" : "workout-clock num",
    title: t("workoutDuration"),
    "aria-label": t("workoutDuration"),
    text: elapsed()
  });
  if (running) {
    clock = setInterval(() => {
      if (node.isConnected) node.textContent = elapsed();
      else {
        clearInterval(clock);
        clock = null;
      }
    }, 1000);
  }
  return node;
}

function workoutTotals(workout) {
  let sets = 0;
  for (const link of workoutExercises(workout.id)) sets += workingSets(link.id).length;
  return { sets };
}

async function finish(workout) {
  if (!workoutExercises(workout.id).some((link) => workingSets(link.id).length > 0)) {
    if (!(await confirmSheet(t("discardWorkout"), t("discardWorkoutBody"), t("discard")))) return;
    await deleteWorkout(workout.id);
    stopRest();
    keepAwake(false);
    navigate("/");
    return;
  }
  await finishWorkout(workout.id, resumable(workout) ? now() : lastActivity(workout));
  stopRest();
  keepAwake(false);
  toast(t("workoutFinished"));
  navigate("/");
}

function dateField(workout, readOnly) {
  if (readOnly) return el("span", { class: "date-field" }, el("span", { class: "date-text", text: formatDay(workout.performed_on) }));
  return el("label", { class: "date-field" }, [
    el("span", { class: "date-text", text: formatDay(workout.performed_on) }),
    icon("calendar"),
    el("input", {
      type: "date",
      class: "date-input",
      "aria-label": t("workoutDate"),
      value: workout.performed_on,
      onclick: (event) => {
        if (matchMedia("(pointer: coarse)").matches) return;
        try {
          event.target.showPicker();
        } catch {}
      },
      onchange: (event) => updateWorkout(workout.id, { performed_on: event.target.value || workout.performed_on })
    })
  ]);
}

function workoutAction(workout, readOnly) {
  if (!workout.finished_at) {
    return el("button", { class: "btn small primary", type: "button", text: t("finishShort"), title: t("finishWorkout"), onclick: () => finish(workout) });
  }
  if (readOnly) {
    return el("button", {
      class: "btn small",
      type: "button",
      text: t("edit"),
      onclick: () => {
        editing.add(workout.id);
        repaint();
      }
    });
  }
  return el("button", {
    class: "btn small primary",
    type: "button",
    text: t("done"),
    onclick: () => {
      editing.delete(workout.id);
      repaint();
    }
  });
}

function renderSummary(container, links) {
  for (const link of links) {
    const exercise = byId("exercises", link.exercise_id);
    if (!exercise) continue;
    const type = typeOf(exercise);
    const sets = setsOf(link.id);
    const ordered = sets.filter((set) => set.is_warmup).concat(sets.filter((set) => !set.is_warmup));
    const list = el("div", { class: "list compact" });
    let index = 0;
    for (const set of ordered) {
      list.append(
        el("div", { class: set.completed_at ? "list-item" : "list-item soft" }, [
          el("span", { class: set.is_warmup ? "set-no warm" : "set-no", text: set.is_warmup ? t("warmupMark") : String(++index) }),
          el("span", { class: "grow num", text: setLabel(set, type) })
        ])
      );
    }
    if (ordered.length === 0) list.append(el("div", { class: "empty", text: t("noWorkingSets") }));
    container.append(
      el("section", { class: "group" }, [
        el("h2", {}, el("a", { class: "plain-link", href: `/exercise/${exercise.id}`, "data-link": "", text: exercise.name })),
        el("div", { class: "card flush" }, list),
        link.notes ? el("p", { class: "tiny group-note", text: link.notes }) : null
      ])
    );
  }
}

export function renderWorkout(container, params) {
  const workout = params.id ? byId("workouts", params.id) : openWorkout();
  if (!workout) {
    keepAwake(false);
    renderPrograms(container, () => renderWorkout(clear(container), params));
    return;
  }

  if (shownWorkout !== workout.id) {
    editing.clear();
    shownWorkout = workout.id;
  }
  keepAwake(!workout.finished_at && resumable(workout));
  const readOnly = Boolean(workout.finished_at) && !editing.has(workout.id);
  const totals = workoutTotals(workout);
  const links = workoutExercises(workout.id);

  container.append(
    el("div", { class: "list-bar" }, [
      el("div", { class: "row" }, [
        dateField(workout, readOnly),
        workoutClock(workout),
        el("span", { class: "grow" }),
        el("button", {
          class: "btn small ghost",
          type: "button",
          "aria-label": t("ariaWorkoutOptions"),
          onclick: () => openWorkoutMenu(workout)
        }, icon("more")),
        workoutAction(workout, readOnly)
      ])
    ])
  );

  container.append(
    el("div", { class: "page-head" }, [
      el("div", { class: "grow" }, [
        el("h1", { text: workout.title || t("workout") }),
        el("div", {
          class: "tiny",
          text: [tn(links.length, "exercise"), tn(totals.sets, "workingSet"), workout.finished_at ? t("finished") : null].filter(Boolean).join(" · ")
        })
      ])
    ])
  );

  if (workout.notes) {
    container.append(el("button", { class: "card note-card", type: "button", text: workout.notes, onclick: () => editWorkoutNotes(workout) }));
  }

  if (readOnly) {
    renderSummary(container, links);
    return;
  }

  if (links.length === 0) {
    container.append(el("div", { class: "empty", text: t("noExercisesYet") }));
  }

  const blocks = links.map((link) => [link, exerciseBlock(workout, link)]).filter(([, block]) => block);
  blocks.forEach(([link, block], position) => {
    container.append(block);
    if (position < blocks.length - 1) {
      container.append(
        restRow(link.rest_after_seconds, t("restBeforeNext"), (value) => updateWorkoutExercise(link.id, { rest_after_seconds: value }), "between")
      );
    }
  });

  container.append(
    el("button", {
      class: "btn block",
      type: "button",
      onclick: () => openExercisePicker((exerciseId) => addExerciseToWorkout(workout.id, exerciseId))
    }, [icon("plus"), t("addExercise")])
  );
}

function openWorkoutMenu(workout) {
  openSheet((close) => [
    el("h2", { text: t("workoutOptions") }),
    workout.finished_at && resumable(workout)
      ? el("button", {
          class: "btn block",
          type: "button",
          text: t("reopenWorkout"),
          onclick: () => {
            updateWorkout(workout.id, { finished_at: null });
            close();
          }
        })
      : null,
    el("button", {
      class: "btn block",
      type: "button",
      text: t("rename"),
      onclick: async () => {
        close();
        const title = await promptSheet(t("rename"), workout.title || "", t("save"), { placeholder: t("sessionNamePlaceholder") });
        if (title !== null) updateWorkout(workout.id, { title: title || null });
      }
    }),
    el("button", {
      class: "btn block",
      type: "button",
      text: t("sessionNotes"),
      onclick: () => {
        close();
        editWorkoutNotes(workout);
      }
    }),
    el("button", {
      class: "btn block danger",
      type: "button",
      text: t("deleteWorkout"),
      onclick: async () => {
        close();
        const confirmed = await confirmSheet(t("deleteWorkout"), t("deleteWorkoutBody"), t("delete"));
        if (confirmed) {
          await deleteWorkout(workout.id);
          if (!workout.finished_at) stopRest();
          navigate("/");
        }
      }
    }),
    cancelButton(close)
  ]);
}
