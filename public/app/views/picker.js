import { el, icon, clear, openSheet, searchField, toast, edgeFade } from "../dom.js";
import { t, muscleGroupName, exerciseMuscleName } from "../i18n.js";
import { MUSCLE_GROUPS, exercisesByRecent, createExercise, nameKey } from "../store.js";
import { openExerciseMenu, profileEditor } from "./exercises.js";
import { CARDIO } from "../types.js";

export function openExercisePicker(onPick, title = t("addExercise")) {
  let query = "";
  let group = "";
  const listNode = el("div", { class: "list" });

  const paint = () => {
    clear(listNode);
    const needle = nameKey(query);
    const matches = exercisesByRecent().filter(
      (exercise) => (!group || exercise.muscle_group === group) && (!needle || nameKey(exercise.name).includes(needle))
    );
    if (needle && !matches.some((exercise) => nameKey(exercise.name) === needle)) {
      listNode.append(el("button", { class: "list-action", type: "button", onclick: () => createFromQuery() }, [icon("plus"), t("createNamed", { name: query.trim() })]));
    }
    if (matches.length === 0 && !needle) {
      listNode.append(el("div", { class: "empty", text: t("noExerciseMatch") }));
    }
    for (const exercise of matches) {
      listNode.append(
        el("div", { class: "picker-row" }, [
          el("button", { class: "picker-pick", type: "button", onclick: () => pick(exercise.id) }, [
            el("span", { class: "picker-name", text: exercise.name }),
            el("span", { class: "badge", text: exerciseMuscleName(exercise) })
          ]),
          el("button", {
            class: "btn small ghost",
            type: "button",
            "aria-label": t("exerciseOptions"),
            onclick: () => openExerciseMenu(exercise, paint)
          }, icon("more"))
        ])
      );
    }
    if (!needle) {
      listNode.append(
        el("button", {
          class: "list-action",
          type: "button",
          onclick: () => {
            if (closeSheet) closeSheet();
            openExerciseCreator("", (exercise) => onPick(exercise.id));
          }
        }, [icon("plus"), t("createNewExercise")])
      );
    }
  };

  let closeSheet = null;
  const createFromQuery = () => {
    if (closeSheet) closeSheet();
    openExerciseCreator(query.trim(), (exercise) => onPick(exercise.id));
  };
  const pick = async (exerciseId) => {
    await onPick(exerciseId);
    if (closeSheet) closeSheet();
  };

  paint();

  closeSheet = openSheet(() => [
    el("h2", { text: title }),
    searchField({
      placeholder: t("searchExercises"),
      oninput: (event) => {
        query = event.target.value;
        paint();
      }
    }),
    edgeFade(el(
      "div",
      { class: "chips" },
      ["All", ...MUSCLE_GROUPS, CARDIO].map((name) =>
        el("button", {
          class: "chip",
          type: "button",
          text: name === "All" ? t("all") : muscleGroupName(name),
          "aria-pressed": (name === "All" && group === "") || name === group ? "true" : "false",
          onclick: (event) => {
            group = name === "All" ? "" : name;
            for (const chip of event.target.parentElement.children) chip.setAttribute("aria-pressed", "false");
            event.target.setAttribute("aria-pressed", "true");
            paint();
          }
        })
      )
    )),
    el("div", { class: "card flush" }, listNode)
  ]);
}

function openExerciseCreator(initialName, onCreated) {
  let name = initialName || "";
  let profile = { type: "weight_reps", muscle_group: MUSCLE_GROUPS[0], secondary: null };
  openSheet((close) => [
    el("h2", { text: t("newExercise") }),
    el("input", {
      type: "text",
      placeholder: t("exerciseNamePlaceholder"),
      value: name,
      oninput: (event) => {
        name = event.target.value;
      }
    }),
    profileEditor(profile, false, (next) => (profile = next)),
    el("div", { class: "row" }, [
      el("button", { class: "btn grow", type: "button", text: t("cancel"), onclick: close }),
      el("button", {
        class: "btn primary grow",
        type: "button",
        text: t("create"),
        onclick: async (event) => {
          if (!name.trim()) return toast(t("nameRequired"));
          event.currentTarget.disabled = true;
          const exercise = await createExercise(name.trim(), profile, profile.type);
          close();
          if (onCreated) onCreated(exercise);
        }
      })
    ])
  ]);
}
