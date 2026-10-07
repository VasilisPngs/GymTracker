import { el, icon, stepper, openSheet, popMenu, confirmSheet, promptSheet, cancelButton, edgeFade, swipeAction, formatDuration } from "../dom.js";
import { t, tn, locale, muscleGroupName, relativeDay } from "../i18n.js";
import {
  MUSCLE_GROUPS,
  exercise,
  exercisesIn,
  groupsInUse,
  setsOf,
  isDone,
  lastDone,
  createExercise,
  updateExercise,
  deleteExercise,
  moveExercise,
  addSet,
  updateSet,
  deleteSet,
  toggleSet
} from "../store.js";
import { startRest } from "../timer.js";
import { navigate, goBack } from "../router.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

const GROUP_KEY = "gymnotes.group";

function storedGroup() {
  try {
    return localStorage.getItem(GROUP_KEY);
  } catch {
    return null;
  }
}

function rememberGroup(group) {
  try {
    if (group) localStorage.setItem(GROUP_KEY, group);
    else localStorage.removeItem(GROUP_KEY);
  } catch {}
}

function range(values, format) {
  if (values.length === 0) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? format.format(low) : format.formatRange(low, high);
}

function summary(row) {
  const sets = setsOf(row.id);
  if (sets.length === 0) return row.settings || "";
  const kilograms = new Intl.NumberFormat(locale(), { style: "unit", unit: "kilogram", maximumFractionDigits: 2, useGrouping: false });
  const weight = range(sets.map((set) => set.weight_kg).filter((kg) => kg > 0), kilograms);
  const reps = range(sets.map((set) => set.reps).filter((count) => count > 0), new Intl.NumberFormat(locale()));
  return [weight, reps ? `${sets.length} × ${reps}` : tn(sets.length, "set")].filter(Boolean).join(" · ");
}

function muscleSelect(value, onChange) {
  return el("label", { class: "field" }, [
    el("span", { class: "tiny", text: t("muscleGroup") }),
    el("select", { onchange: (event) => onChange(event.target.value) }, [
      value ? null : el("option", { value: "", text: t("chooseGroup"), disabled: true, selected: true }),
      ...MUSCLE_GROUPS.map((group) => el("option", { value: group, text: muscleGroupName(group), selected: group === value }))
    ])
  ]);
}

function openCreator(group) {
  let name = "";
  let muscle = group;
  openSheet(
    (close) => {
      const create = el("button", { class: "btn primary grow", type: "submit", text: t("create"), disabled: true });
      const validate = () => {
        create.disabled = !name.trim() || !muscle;
      };
      return el(
        "form",
        {
          onsubmit: async (event) => {
            event.preventDefault();
            if (create.disabled) return;
            close();
            const row = await createExercise(name.trim(), muscle);
            navigate(`/exercise/${row.id}`);
          }
        },
        [
          el("h2", { text: t("newExercise") }),
          el("input", {
            type: "text",
            autocomplete: "off",
            enterKeyHint: "done",
            placeholder: t("exerciseNamePlaceholder"),
            oninput: (event) => {
              name = event.target.value;
              validate();
            }
          }),
          muscleSelect(muscle, (value) => {
            muscle = value;
            validate();
          }),
          el("div", { class: "row" }, [el("button", { class: "btn grow", type: "button", text: t("cancel"), onclick: close }), create])
        ]
      );
    },
    null,
    true
  );
}

function groupChips(groups, active) {
  const chip = (group, label) =>
    el("button", {
      class: group === active ? "chip on" : "chip",
      type: "button",
      text: label,
      onclick: () => {
        rememberGroup(group);
        navigate("/");
      }
    });
  const strip = el("div", { class: "chips" }, [chip(null, t("all")), ...groups.map((group) => chip(group, muscleGroupName(group)))]);
  requestAnimationFrame(() => {
    const pressed = strip.querySelector(".chip.on");
    if (!pressed) return;
    const over = pressed.getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (over > 0) strip.scrollLeft += over + 32;
  });
  return edgeFade(strip);
}

function exerciseRow(row) {
  const sets = setsOf(row.id);
  const done = sets.filter(isDone).length;
  const last = lastDone(row.id);
  const detail = [summary(row), last ? relativeDay(last) : null].filter(Boolean).join(" · ");
  return el("a", { class: "list-item", href: `/exercise/${row.id}`, "data-link": "" }, [
    el("span", { class: "grow" }, [el("div", { text: row.name }), detail ? el("div", { class: "tiny", text: detail }) : null]),
    done > 0 ? el("span", { class: "row-value ticked num", text: `${done}/${sets.length}` }) : null,
    icon("chevron")
  ]);
}

export function renderExercises(container) {
  const groups = groupsInUse();
  const stored = storedGroup();
  const active = groups.includes(stored) ? stored : null;
  container.append(
    el("h1", { text: t("exercisesTitle") })
  );
  barActions.append(el("button", { class: "bar-btn", type: "button", onclick: () => openCreator(active) }, icon("plus")));
  if (groups.length > 1) container.append(el("div", { class: "list-bar" }, groupChips(groups, active)));
  if (groups.length === 0) {
    container.append(
      el("div", { class: "empty" }, [
        el("p", { text: t("noExercises") }),
        el("button", { class: "btn primary", type: "button", text: t("newExercise"), onclick: () => openCreator(null) })
      ])
    );
    return;
  }
  for (const group of active ? [active] : groups) {
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: muscleGroupName(group) }),
        el("div", { class: "card flush" }, el("div", { class: "list" }, exercisesIn(group).map(exerciseRow)))
      ])
    );
  }
}

async function editText(row, column, title, placeholder) {
  const value = await promptSheet(title, row[column] || "", t("save"), { placeholder, multiline: column === "notes" });
  if (value !== null) updateExercise(row.id, { [column]: value || null });
}

function editRest(row) {
  openSheet((close) => [
    el("h2", { text: t("rest") }),
    stepper(row.rest_seconds, 15, 0, (value) => updateExercise(row.id, { rest_seconds: value || null }), { duration: true }),
    el("p", { class: "tiny", text: t("restHint") }),
    cancelButton(close, t("done"))
  ]);
}

function openSetMenu(set, index) {
  openSheet((close) => [
    el("h2", { text: t("setOptions", { n: index + 1 }) }),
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

function openMenu(row, anchor) {
  const siblings = exercisesIn(row.muscle_group);
  const index = siblings.findIndex((item) => item.id === row.id);
  popMenu(anchor, [
    [
      {
        icon: "pencil",
        label: t("rename"),
        onSelect: async () => {
          const name = await promptSheet(t("rename"), row.name, t("save"), { placeholder: t("exerciseNamePlaceholder") });
          if (name) updateExercise(row.id, { name });
        }
      },
      {
        icon: "tag",
        label: t("muscleGroup"),
        detail: row.muscle_group ? muscleGroupName(row.muscle_group) : t("chooseGroup"),
        options: [
          ...(row.muscle_group ? [] : [{ value: "", text: t("chooseGroup"), disabled: true, selected: true }]),
          ...MUSCLE_GROUPS.map((group) => ({ value: group, text: muscleGroupName(group), selected: group === row.muscle_group }))
        ],
        onSelect: (value) => updateExercise(row.id, { muscle_group: value })
      }
    ],
    [
      { icon: "arrowUp", label: t("moveUp"), disabled: index <= 0, onSelect: () => moveExercise(row.id, -1) },
      { icon: "arrowDown", label: t("moveDown"), disabled: index < 0 || index >= siblings.length - 1, onSelect: () => moveExercise(row.id, 1) }
    ],
    [
      {
        icon: "trash",
        label: t("deleteExercise"),
        danger: true,
        onSelect: async () => {
          if (!(await confirmSheet(t("deleteExercise"), t("deleteExerciseBody"), t("delete"), true))) return;
          await deleteExercise(row.id);
          goBack("/");
        }
      }
    ]
  ]);
}

function setRow(row, set, index) {
  const done = isDone(set);
  const grid = el("div", { class: done ? "set-grid done" : "set-grid" }, [
    matchMedia("(pointer: coarse)").matches
      ? el("span", { class: "set-index", text: String(index + 1) })
      : el("button", { class: "set-index", type: "button", text: String(index + 1), onclick: () => openSetMenu(set, index) }),
    stepper(set.weight_kg, 2.5, 0, (value) => updateSet(set.id, { weight_kg: value }), { decimal: true }),
    stepper(set.reps, 1, 0, (value) => updateSet(set.id, { reps: value })),
    el(
      "button",
      {
        class: done ? "check on" : "check",
        type: "button",
        onclick: async () => {
          if (await toggleSet(set.id)) startRest(row.rest_seconds);
        }
      },
      icon("check")
    )
  ]);
  return swipeAction(grid, t("delete"), () => deleteSet(set.id));
}

export function renderExercise(container, params) {
  const row = exercise(params.id);
  if (!row) {
    container.append(el("div", { class: "empty", text: t("exerciseNotFound") }));
    return;
  }
  const sets = setsOf(row.id);
  const last = lastDone(row.id);
  barLead.append(el("button", { class: "bar-btn", type: "button", onclick: () => goBack("/") }, icon("back")));
  barActions.append(el("button", { class: "bar-btn", type: "button", onclick: (event) => openMenu(row, event.currentTarget) }, icon("more")));

  container.append(
    el("div", { class: "large-title" }, [
      el("h1", { text: row.name }),
      el("div", { class: "tiny", text: [muscleGroupName(row.muscle_group), last ? t("lastDone", { when: relativeDay(last) }) : t("neverDone")].join(" · ") })
    ])
  );

  const card = el("div", { class: "card flush" });
  if (sets.length > 0) {
    card.append(
      el("div", { class: "set-grid header" }, [
        el("span", { text: t("colSet") }),
        el("span", { text: t("colWeight") }),
        el("span", { text: t("colReps") }),
        el("span")
      ])
    );
  }
  sets.forEach((set, index) => card.append(setRow(row, set, index)));
  card.append(
    el("div", { class: "exercise-foot" }, [
      el("button", { class: "btn small grow", type: "button", onclick: () => addSet(row.id) }, [icon("plus"), t("addSet")]),
      sets.length > 0
        ? el("button", { class: "btn small", type: "button", onclick: () => editRest(row) }, [
            icon("timer"),
            el("span", { class: "num", text: row.rest_seconds ? formatDuration(row.rest_seconds) : t("restOff") })
          ])
        : null
    ])
  );
  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("setsHeading") }),
      card,
      sets.some(isDone) ? el("p", { class: "tiny group-note", text: t("setsNote") }) : null
    ])
  );

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("machineSettings") }),
      el("button", {
        class: row.settings ? "card note-card" : "card note-card empty-value",
        type: "button",
        text: row.settings || t("addSettings"),
        onclick: () => editText(row, "settings", t("machineSettings"), t("settingsPlaceholder"))
      })
    ])
  );

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("notes") }),
      el("button", {
        class: row.notes ? "card note-card" : "card note-card empty-value",
        type: "button",
        text: row.notes || t("addNotes"),
        onclick: () => editText(row, "notes", t("notes"), t("notesPlaceholder"))
      })
    ])
  );
}
