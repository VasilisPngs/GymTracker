import { el, guarded, icon, iconButton, moreButton } from "../dom.js";
import { openDialog, popMenu, confirmDialog, promptDialog, chooseDialog } from "../dialogs.js";
import { stepper, selectField, chipStrip, filterChip, setIndex, swipeAction, sortable, formatDuration, emptyState, notFound, snackbar, pageHead, setFab } from "../ui.js";
import { t, tn, formatter, historyLoss, sentences, weightFormat } from "../i18n.js";
import {
  groupOrder,
  groupName,
  groupNameTaken,
  exercise,
  exercisesIn,
  groupsInUse,
  setsOf,
  createExercise,
  addGroup,
  updateExercise,
  deleteExercise,
  historyCount,
  moveExercise,
  setExerciseOrder,
  addSet,
  updateSet,
  deleteSet,
  restoreRow
} from "../store.js";
import { navigate, goBack, currentRoute } from "../router.js";
import { readLocal, writeLocal } from "../storage.js";
import { stopRestForExercise } from "../timer.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

const GROUP_KEY = "gymtracker.group";
const NEW_GROUP = "+";

function range(values, format) {
  if (values.length === 0) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? format.format(low) : format.formatRange(low, high);
}

function exerciseSummary(row) {
  const sets = setsOf(row.id);
  if (sets.length === 0) return row.settings || "";
  const weight = range(sets.map((set) => set.weight_kg).filter((kg) => kg > 0), weightFormat());
  const reps = range(sets.map((set) => set.reps).filter((count) => count > 0), formatter(Intl.NumberFormat));
  return [weight, reps ? `${sets.length} × ${reps}` : tn(sets.length, "set")].filter(Boolean).join(" · ");
}

const groupOptions = () => [...groupOrder().map((group) => ({ value: group, label: groupName(group) })), { value: NEW_GROUP, label: t("addGroup") }];

async function chooseGroup(current) {
  const picked = await chooseDialog(t("muscleGroup"), groupOptions(), current);
  if (picked !== NEW_GROUP) return picked;
  const name = await promptDialog(t("addGroup"), "", { label: t("namePlaceholder"), action: t("add"), required: true, invalid: (next) => groupNameTaken(next) });
  return name ? addGroup(name) : null;
}

export function openCreator(group, onCreated) {
  let name = "";
  let muscle = group;
  openDialog((close) => {
    const create = el("button", { class: "btn text", type: "submit", text: t("add"), disabled: true });
    const validate = () => {
      create.disabled = !name.trim() || !muscle;
    };
    const field = selectField(
      t("muscleGroup"),
      muscle ? groupName(muscle) : "",
      guarded(async () => {
        const picked = await chooseGroup(muscle);
        if (!picked) return;
        muscle = picked;
        field.show(groupName(muscle));
        validate();
      })
    );
    return el(
      "form",
      {
        onsubmit: async (event) => {
          event.preventDefault();
          if (create.disabled) return;
          create.disabled = true;
          close();
          const row = await createExercise(name.trim(), muscle);
          if (onCreated) onCreated(row.id);
          else navigate(`/exercise/${row.id}`);
        }
      },
      [
        el("h2", { text: t("newExercise") }),
        el("label", { class: "field" }, [
          el("input", {
            type: "text",
            name: "value",
            autocomplete: "off",
            enterKeyHint: "done",
            placeholder: " ",
            oninput: (event) => {
              name = event.target.value;
              validate();
            }
          }),
          el("span", { text: t("namePlaceholder") })
        ]),
        field,
        el("div", { class: "dialog-actions" }, [el("button", { class: "btn text", type: "button", text: t("cancel"), onclick: close }), create])
      ]
    );
  });
}

function groupChips(groups, active) {
  const chip = (group, label) =>
    filterChip(label, group === active, () => {
      writeLocal(GROUP_KEY, group);
      navigate("/exercises");
    });
  return chipStrip([chip(null, t("all")), ...groups.map((group) => chip(group, groupName(group)))]);
}

function exerciseRow(row, draggable) {
  const detail = exerciseSummary(row);
  if (!draggable) {
    return el("a", { class: "list-item action", href: `/exercise/${row.id}`, "data-link": "" }, [
      el("span", { class: "grow" }, [el("div", { text: row.name }), detail ? el("div", { class: "supporting", text: detail }) : null])
    ]);
  }
  return el("div", { class: "list-item manage", "data-key": row.id }, [
    el("button", { class: "drag-handle", type: "button", ariaLabel: t("moveNamed", { name: row.name }), ariaHasPopup: "menu", ariaExpanded: "false" }, icon("grip")),
    el("a", { class: "grow", href: `/exercise/${row.id}`, "data-link": "" }, [el("div", { text: row.name }), detail ? el("div", { class: "supporting", text: detail }) : null])
  ]);
}

export function renderExercises(container) {
  const groups = groupsInUse();
  const stored = readLocal(GROUP_KEY);
  const active = groups.includes(stored) ? stored : null;
  container.dataset.title = t("exercisesTitle");
  container.append(pageHead(t("exercisesTitle")));
  if (groups.length === 0) {
    const empty = emptyState("dumbbell", t("noExercises"), null, el("button", { class: "btn", type: "button", text: t("newExercise"), onclick: () => openCreator(null) }));
    empty.classList.add("page");
    container.append(empty);
    return;
  }
  setFab({ icon: "add", label: t("newExercise"), onClick: () => openCreator(active) });
  if (groups.length > 1) container.append(el("div", { class: "list-bar" }, groupChips(groups, active)));
  const sections = (active ? [active] : groups).map((group) => {
    const rows = exercisesIn(group);
    const draggable = rows.length > 1;
    const list = el("div", { class: "list" }, rows.map((row) => exerciseRow(row, draggable)));
    return el("section", { class: "group" }, [el("h2", { text: groupName(group) }), draggable ? sortable(list, (ids) => setExerciseOrder(group, ids)) : list]);
  });
  if (!active && sections.length > 1) container.append(el("div", { class: "group-grid" }, sections));
  else container.append(...sections);
}

const editText = guarded(async (row, column, title) => {
  const current = exercise(row.id) || row;
  const value = await promptDialog(title, current[column] || "", { label: title, multiline: column === "notes" });
  if (value !== null) await updateExercise(row.id, { [column]: value || null });
});

function editRest(row) {
  const current = exercise(row.id) || row;
  openDialog((close) => [
    el("h2", { text: t("rest") }),
    stepper(current.rest_seconds, 15, 0, (value) => updateExercise(row.id, { rest_seconds: value || null }), { duration: true, max: 3600, label: t("rest") }),
    el("p", { text: t("restHint") }),
    el("div", { class: "dialog-actions" }, el("button", { class: "btn text", type: "button", text: t("done"), onclick: close }))
  ]);
}

export function restButton(row) {
  const time = row.rest_seconds ? formatDuration(row.rest_seconds) : t("restOff");
  return el("button", { class: "btn tonal", type: "button", ariaLabel: `${t("rest")}: ${time}`, ariaHasPopup: "dialog", onclick: () => editRest(row) }, [icon("timer"), el("span", { class: "num", text: time })]);
}

const cardParent = () => (currentRoute().tab === "/" ? "/" : "/exercises");

function openMenu(row, anchor) {
  const siblings = exercisesIn(row.muscle_group);
  const index = siblings.findIndex((item) => item.id === row.id);
  popMenu(anchor, [
    [
      {
        icon: "pencil",
        label: t("rename"),
        onSelect: async () => {
          const name = await promptDialog(t("rename"), row.name, { label: t("namePlaceholder"), required: true });
          if (name) updateExercise(row.id, { name });
        }
      },
      {
        icon: "tag",
        label: t("muscleGroup"),
        detail: groupName(row.muscle_group),
        onSelect: async () => {
          const picked = await chooseGroup(row.muscle_group);
          if (picked && picked !== row.muscle_group) updateExercise(row.id, { muscle_group: picked });
        }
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
        onSelect: async () => {
          const body = sentences([t("deleteExerciseBody"), historyLoss(historyCount([row.id]))]);
          if (!(await confirmDialog(t("deleteExercise"), body, t("delete")))) return;
          stopRestForExercise(row.id);
          await deleteExercise(row.id, true);
          goBack(cardParent());
        }
      }
    ]
  ]);
}

function setRow(set, index) {
  let dropped = false;
  const dropSet = async () => {
    if (dropped) return false;
    dropped = true;
    await deleteSet(set.id);
    snackbar(t("setDeleted"), t("undo"), () => restoreRow("exercise_sets", set.id));
  };
  const grid = el("div", { class: "set-grid plan" }, [
    setIndex(index, dropSet),
    stepper(set.weight_kg, 2.5, 0, (value) => updateSet(set.id, { weight_kg: value }), { decimal: true, label: `${t("colWeight")}, ${t("setNumber", { n: index + 1 })}` }),
    stepper(set.reps, 1, 0, (value) => updateSet(set.id, { reps: value }), { label: `${t("colReps")}, ${t("setNumber", { n: index + 1 })}` })
  ]);
  return swipeAction(grid, "trash", dropSet);
}

export function renderExercise(container, params) {
  barLead.append(iconButton("back", t("back"), () => goBack(cardParent())));
  const row = exercise(params.id);
  if (!row) {
    container.append(notFound(t("exerciseNotFound")));
    return;
  }
  const sets = setsOf(row.id);
  const group = groupName(row.muscle_group);
  barActions.append(moreButton(t("moreOptions"), (event) => openMenu(row, event.currentTarget)));
  container.dataset.title = row.name;
  container.dataset.subtitle = group;

  const card = el("div", { class: "exercise-card" });
  if (sets.length > 0) card.append(el("div", { class: "set-grid plan header" }, [el("span", { text: t("colSet") }), el("span", { text: t("colWeight") }), el("span", { text: t("colReps") })]));
  sets.forEach((set, index) => card.append(setRow(set, index)));
  card.append(
    el("div", { class: "exercise-foot" }, [
      el("button", { class: "btn tonal grow", type: "button", onclick: () => addSet(row.id) }, [icon("add"), t("addSet")]),
      sets.length > 0 ? restButton(row) : null
    ])
  );
  const text = (column, label, empty) =>
    el("button", { class: "list-item action text", type: "button", onclick: () => editText(row, column, label) }, [
      el("span", { class: "grow", text: row[column] || empty }),
      icon(row[column] ? "pencil" : "add")
    ]);
  container.append(
    pageHead(row.name, group),
    el("div", { class: "panes supporting-panes" }, [
      el("div", { class: "pane-main" }, el("section", { class: "group" }, [el("h2", { text: t("setsHeading") }), card])),
      el("div", { class: "pane-fixed" }, [
        el("section", { class: "group" }, [el("h2", { text: t("machineSettings") }), text("settings", t("machineSettings"), t("addSettings"))]),
        el("section", { class: "group" }, [el("h2", { text: t("notes") }), text("notes", t("notes"), t("addNotes"))])
      ])
    ])
  );
}
