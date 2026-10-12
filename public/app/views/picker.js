import { el, icon, openSheet, sheetBar } from "../dom.js";
import { t } from "../i18n.js";
import { groupsInUse, groupName, exercisesIn } from "../store.js";
import { openCreator } from "./cards.js";

export function pickExercise(title, onPick, taken = new Set()) {
  openSheet((close) => [
    sheetBar(title, close, null),
    el("div", { class: "card flush" }, el("button", { class: "list-action", type: "button", text: `${t("newExercise")}…`, onclick: () => { close(); openCreator(null, onPick); } })),
    ...groupsInUse().map((group) =>
      el("section", { class: "group" }, [
        el("h2", { class: "prominent", text: groupName(group) }),
        el(
          "div",
          { class: "card flush" },
          el(
            "div",
            { class: "list" },
            exercisesIn(group).map((row) =>
              el(
                "button",
                {
                  class: "list-item",
                  type: "button",
                  disabled: taken.has(row.id),
                  onclick: () => {
                    close();
                    onPick(row.id);
                  }
                },
                [el("span", { class: "grow", text: row.name }), taken.has(row.id) ? icon("check") : null]
              )
            )
          )
        )
      ])
    )
  ]);
}
