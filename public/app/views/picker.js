import { el, icon, openSheet } from "../dom.js";
import { t } from "../i18n.js";
import { groupsInUse, groupName, exercisesIn } from "../store.js";
import { openCreator } from "./cards.js";

export function pickExercise(title, onPick) {
  openSheet((close) => [
    el("h2", { text: title }),
    el(
      "button",
      {
        class: "list-item action add",
        type: "button",
        onclick: () => {
          close();
          openCreator(null, onPick);
        }
      },
      [icon("add"), t("newExercise")]
    ),
    ...groupsInUse().map((group) =>
      el("section", { class: "group" }, [
        el("h2", { text: groupName(group) }),
        el(
          "div",
          { class: "list" },
          exercisesIn(group).map((row) =>
            el(
              "button",
              {
                class: "list-item action",
                type: "button",
                onclick: () => {
                  close();
                  onPick(row.id);
                }
              },
              el("span", { class: "grow", text: row.name })
            )
          )
        )
      ])
    )
  ]);
}
