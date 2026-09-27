import { el, icon, clear, openSheet, searchField, toast } from "../dom.js";
import { t, muscleGroupName, exerciseMuscleName } from "../i18n.js";
import { MUSCLE_GROUPS, exercisesByRecent, createExercise, exerciseByName } from "../store.js";
import { nameKey } from "../muscles.js";
import { openExerciseMenu, muscleEditor } from "./exercises.js";

const SUGGEST_MIN = 3;
const SUGGEST_DELAY = 600;
const SUGGEST_TIMEOUT = 6000;
const CREATE_WAIT = 2500;
const suggestions = new Map();

function suggestMuscle(name) {
  const known = exerciseByName(name);
  if (known) return Promise.resolve({ muscle_group: known.muscle_group, region: known.region || null, secondary: known.secondary || null });
  const key = nameKey(name);
  if (!suggestions.has(key)) {
    const request = fetch("/api/suggest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(SUGGEST_TIMEOUT)
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body) => (body && body.muscle && MUSCLE_GROUPS.includes(body.muscle.muscle_group) ? body.muscle : null))
      .catch(() => {
        suggestions.delete(key);
        return null;
      });
    suggestions.set(key, request);
  }
  return suggestions.get(key);
}

export function openExercisePicker(onPick, title = t("addExercise")) {
  let query = "";
  let group = "";
  const listNode = el("div", { class: "list" });

  const paint = () => {
    clear(listNode);
    const needle = query.trim().toLowerCase();
    const matches = exercisesByRecent().filter((exercise) => {
      const matchesGroup = !group || exercise.muscle_group === group;
      const matchesQuery = !needle || exercise.name.toLowerCase().includes(needle);
      return matchesGroup && matchesQuery;
    });
    if (needle && !matches.some((exercise) => exercise.name.toLowerCase() === needle)) {
      listNode.append(
        el("button", { class: "list-item", type: "button", onclick: () => createFromQuery() }, [
          el("span", { class: "grow", text: t("createNamed", { name: query.trim() }) }),
          el("span", { class: "badge" }, icon("plus"))
        ])
      );
    }
    if (matches.length === 0 && !needle) {
      listNode.append(el("div", { class: "empty", text: t("noExerciseMatch") }));
    }
    for (const exercise of matches) {
      listNode.append(
        el("div", { class: "picker-row" }, [
          el("button", { class: "list-item", type: "button", onclick: () => pick(exercise.id) }, [
            el("span", { class: "picker-name", text: exercise.name }),
            el("span", { class: "badge", text: exerciseMuscleName(exercise) })
          ]),
          el("button", {
            class: "btn small",
            type: "button",
            "aria-label": t("exerciseOptions"),
            onclick: () => openExerciseMenu(exercise, paint)
          }, icon("more"))
        ])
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
    el(
      "div",
      { class: "chips" },
      ["All", ...MUSCLE_GROUPS].map((name) =>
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
    ),
    listNode,
    el("button", {
      class: "btn block",
      type: "button",
      text: t("createNewExercise"),
      onclick: () => {
        if (closeSheet) closeSheet();
        openExerciseCreator(query, (exercise) => onPick(exercise.id));
      }
    })
  ]);
}

function openExerciseCreator(initialName, onCreated) {
  let name = initialName || "";
  let muscle = { muscle_group: MUSCLE_GROUPS[0], region: null, secondary: null };
  let touched = false;
  let pending = null;
  let timer = 0;
  const editor = muscleEditor(muscle, (next) => {
    touched = true;
    muscle = next;
  });
  const guess = () => {
    clearTimeout(timer);
    const asked = name.trim();
    if (touched || asked.length < SUGGEST_MIN) return (pending = null);
    const request = suggestMuscle(asked);
    pending = request;
    request.then((next) => {
      if (!next || touched || pending !== request) return;
      muscle = next;
      editor.show(next);
    });
    return request;
  };
  openSheet((close) => [
    el("h2", { text: t("newExercise") }),
    el("input", {
      type: "text",
      placeholder: t("exerciseNamePlaceholder"),
      value: name,
      oninput: (event) => {
        name = event.target.value;
        clearTimeout(timer);
        timer = setTimeout(guess, SUGGEST_DELAY);
      }
    }),
    editor,
    el("button", {
      class: "btn primary block",
      type: "button",
      text: t("create"),
      onclick: async (event) => {
        if (!name.trim()) return toast(t("nameRequired"));
        event.currentTarget.disabled = true;
        const request = guess();
        if (request) await Promise.race([request, new Promise((resolve) => setTimeout(resolve, CREATE_WAIT))]);
        const exercise = await createExercise(name.trim(), muscle);
        close();
        if (onCreated) onCreated(exercise);
      }
    })
  ], () => clearTimeout(timer));
  guess();
}
