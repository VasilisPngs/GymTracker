import { el, toast, confirmSheet } from "../dom.js";
import { exportData, planImport, applyImport } from "../store.js";
import { t, language, languages, setLanguage, tn } from "../i18n.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { unit, units, setUnit } from "../units.js";

function row(label, control) {
  return el("label", { class: "list-item" }, [el("span", { class: "grow", text: label }), control]);
}

async function download() {
  const payload = await exportData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = el("a", { href: url, download: `gymtracker-${payload.exportedAt.slice(0, 10)}.json` });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(t("backupExported"));
}

async function restore(file) {
  let payload = null;
  try {
    payload = JSON.parse(await file.text());
  } catch {}
  const plan = payload ? planImport(payload) : null;
  if (!plan) return toast(t("backupInvalid"));
  if (plan.entries.length === 0) return toast(t("backupNothingNew"));
  const { counts } = plan;
  const items = [
    counts.workouts ? tn(counts.workouts, "session") : null,
    counts.sets ? tn(counts.sets, "set") : null,
    counts.exercises ? tn(counts.exercises, "exercise") : null,
    counts.programs ? tn(counts.programs, "program") : null
  ].filter(Boolean);
  const body = items.length ? t("backupImportBody", { items: items.join(", ") }) : t("backupImportDetails");
  if (!(await confirmSheet(t("importBackup"), body, t("importPrograms")))) return;
  await applyImport(plan);
  toast(t("backupImported"));
}

function pickBackup() {
  const input = el("input", {
    type: "file",
    accept: "application/json,.json",
    hidden: true,
    onchange: () => {
      const file = input.files[0];
      input.remove();
      if (file) restore(file);
    }
  });
  document.body.append(input);
  input.click();
}

export function renderSettings(container) {
  container.append(el("div", { class: "list-bar" }, [el("h1", { text: t("settingsTitle") })]));

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("preferences") }),
      el("div", { class: "card flush" }, [
        el("div", { class: "list" }, [
          row(
            t("theme"),
            el(
              "select",
              {
                class: "row-select",
                onchange: (event) => {
                  const next = event.target.value;
                  event.target.blur();
                  setTheme(next);
                }
              },
              themeModes().map((mode) =>
                el("option", {
                  value: mode,
                  text: t(`theme${mode[0].toUpperCase()}${mode.slice(1)}`),
                  selected: mode === themeMode()
                })
              )
            )
          ),
          row(
            t("language"),
            el(
              "select",
              {
                class: "row-select",
                onchange: (event) => {
                  const next = event.target.value;
                  event.target.blur();
                  setLanguage(next);
                }
              },
              languages().map((code) =>
                el("option", { value: code, text: code === "el" ? "Ελληνικά" : "English", selected: code === language() })
              )
            )
          ),
          row(
            t("weightUnit"),
            el(
              "select",
              {
                class: "row-select",
                onchange: (event) => {
                  const next = event.target.value;
                  event.target.blur();
                  setUnit(next);
                }
              },
              units().map((code) => el("option", { value: code, text: t(code === "lb" ? "unitLb" : "unitKg"), selected: code === unit() }))
            )
          )
        ])
      ])
    ])
  );

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("backup") }),
      el("div", { class: "card flush" }, [
        el("div", { class: "list" }, [
          el("button", { class: "list-action", type: "button", text: t("exportBackup"), onclick: download }),
          el("button", { class: "list-action", type: "button", text: t("importBackup"), onclick: pickBackup })
        ])
      ])
    ])
  );
}
