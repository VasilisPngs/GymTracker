import { el, clear, formatDuration, toast } from "../dom.js";
import { t, exerciseMuscleName } from "../i18n.js";
import { exerciseByName, importPrograms } from "../store.js";
import { decodePrograms } from "../share.js";
import { rememberActive } from "./programs.js";
import { navigate } from "../router.js";

function plan(item) {
  const parts = [];
  if (item.target_sets && item.target_reps) parts.push(`${item.target_sets} × ${item.target_reps}`);
  else if (item.target_sets) parts.push(`${item.target_sets} ×`);
  if (item.rest_seconds) parts.push(formatDuration(item.rest_seconds));
  if (exerciseByName(item.name)) parts.push(t("alreadyYours"));
  return parts.join(" · ");
}

function programCard(program) {
  const rows =
    program.exercises.length === 0
      ? [el("div", { class: "empty", text: t("programEmpty") })]
      : program.exercises.map((item) =>
          el("div", { class: "list-item" }, [
            el("span", { class: "grow" }, [el("div", { text: item.name }), el("div", { class: "tiny", text: plan(item) })]),
            el("span", { class: "badge", text: exerciseMuscleName(item) })
          ])
        );
  return el("section", { class: "group" }, [el("h2", { text: program.title }), el("div", { class: "card flush" }, el("div", { class: "list" }, rows))]);
}

export function renderShare(container) {
  const fragment = location.hash.slice(1);
  const body = el("div", { class: "share-view" });
  container.append(body);
  decodePrograms(fragment).then((programs) => {
    if (!body.isConnected) return;
    clear(body);
    if (!programs) {
      body.append(el("div", { class: "empty", text: t("invalidShare") }));
      return;
    }
    body.append(
      el("div", { class: "list-bar" }, [
        el("h1", { text: programs.length === 1 ? t("sharedProgram") : t("sharedPrograms") }),
        el("div", { class: "tiny", text: t("sharedHint") })
      ]),
      ...programs.map(programCard),
      el("div", { class: "row" }, [
        el("button", { class: "btn grow", type: "button", text: t("cancel"), onclick: () => navigate("/", true) }),
        el("button", {
          class: "btn primary grow",
          type: "button",
          text: t("importPrograms"),
          onclick: async (event) => {
            event.currentTarget.disabled = true;
            const created = await importPrograms(programs);
            rememberActive(created[0].id);
            toast(t("programsImported"));
            navigate("/", true);
          }
        })
      ])
    );
  });
}
