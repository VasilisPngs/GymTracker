import { el, toast, plural, confirmSheet } from "../dom.js";
import { exportData, planImport, applyImport } from "../store.js";
import { t, language, languages, setLanguage } from "../i18n.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { detailLevel, detailLevels, setDetailLevel } from "../prefs.js";

function field(label, control) {
  return el("label", { class: "field" }, [el("span", { class: "tiny", text: label }), control]);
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
    counts.workouts ? plural(counts.workouts, "session") : null,
    counts.sets ? plural(counts.sets, "set") : null,
    counts.exercises ? plural(counts.exercises, "exercise") : null,
    counts.programs ? plural(counts.programs, "program") : null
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
    el("div", { class: "card" }, [
      el("h2", { text: t("appearance") }),
      field(
        t("theme"),
        el(
          "select",
          {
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
      field(
        t("language"),
        el(
          "select",
          {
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
      )
    ])
  );

  container.append(
    el("div", { class: "card" }, [
      el("h2", { text: t("muscleDetail") }),
      el(
        "select",
        {
          "aria-label": t("muscleDetail"),
          onchange: (event) => {
            const next = event.target.value;
            event.target.blur();
            setDetailLevel(next);
          }
        },
        detailLevels().map((level) =>
          el("option", { value: level, text: t(`detail${level[0].toUpperCase()}${level.slice(1)}`), selected: level === detailLevel() })
        )
      )
    ])
  );

  container.append(
    el("div", { class: "card" }, [
      el("h2", { text: t("backup") }),
      el("button", { class: "btn block", type: "button", text: t("exportBackup"), onclick: download }),
      el("button", { class: "btn block", type: "button", text: t("importBackup"), onclick: pickBackup })
    ])
  );
}
