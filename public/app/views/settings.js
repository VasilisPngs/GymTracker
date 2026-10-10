import { el, clear, toast, confirmAction, switchInput } from "../dom.js";
import { exportData, planImport, applyImport } from "../store.js";
import { t, language, languages, setLanguage, tn, locale } from "../i18n.js";
import { syncEvents, getSyncState, requestSync } from "../sync.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { pushSupported, pushEnabled, enablePush, disablePush } from "../push.js";

function row(label, control) {
  return el("label", { class: "list-item" }, [el("span", { class: "grow", text: label }), control]);
}

function save(file) {
  const url = URL.createObjectURL(file);
  const anchor = el("a", { href: url, download: file.name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportBackup() {
  const payload = await exportData();
  const file = new File([JSON.stringify(payload, null, 2)], `gymnotes-${payload.exportedAt.slice(0, 10)}.json`, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  save(file);
  toast(t("backupExported"));
}

async function restore(file, anchor) {
  let payload = null;
  try {
    payload = JSON.parse(await file.text());
  } catch {}
  const plan = payload ? planImport(payload) : null;
  if (!plan) return toast(t("backupInvalid"));
  if (plan.entries.length === 0) return toast(t("backupNothingNew"));
  const { counts } = plan;
  const items = [counts.exercises ? tn(counts.exercises, "exercise") : null, counts.sets ? tn(counts.sets, "set") : null].filter(Boolean);
  if (!(await confirmAction(anchor, t("importBackup"), t("backupImportBody", { items: items.join(", ") }), t("importAction"), false))) return;
  await applyImport(plan);
  toast(t("backupImported"));
}

function pickBackup(event) {
  const anchor = event.currentTarget;
  const input = el("input", {
    type: "file",
    accept: "application/json,.json",
    hidden: true,
    oncancel: () => input.remove(),
    onchange: () => {
      const file = input.files[0];
      input.remove();
      if (file) restore(file, anchor);
    }
  });
  document.body.append(input);
  input.click();
}

function syncNote() {
  const note = el("p", { class: "tiny group-note" });
  const paint = () => {
    if (note.dataset.painted && !note.isConnected) return syncEvents.removeEventListener("state", paint);
    note.dataset.painted = "1";
    const { pending } = getSyncState();
    note.hidden = pending === 0;
    clear(note);
    if (pending === 0) return;
    const key = new Intl.PluralRules(locale()).select(pending) === "one" ? "unsyncedOne" : "unsyncedOther";
    note.append(`${t(key, { count: pending })} `, el("button", { class: "note-action", type: "button", text: t("syncNow"), onclick: () => requestSync() }));
  };
  syncEvents.addEventListener("state", paint);
  paint();
  return note;
}

export function renderSettings(container) {
  container.append(el("h1", { text: t("settingsTitle") }));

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
                el("option", { value: code, text: new Intl.DisplayNames([code], { type: "language" }).of(code), selected: code === language() })
              )
            )
          )
        ])
      ])
    ])
  );

  if (pushSupported) {
    const alerts = switchInput(pushEnabled(), async (next) => {
      try {
        if (next) await enablePush();
        else await disablePush();
      } catch {
        toast(Notification.permission === "denied" ? t("notificationsBlocked") : t("notificationsFailed"));
      }
      alerts.checked = pushEnabled();
    });
    container.append(
      el("section", { class: "group" }, [
        el("h2", { text: t("notifications") }),
        el("div", { class: "card flush" }, [el("div", { class: "list" }, [row(t("restAlerts"), alerts)])]),
        el("p", { class: "tiny group-note", text: t("restAlertsNote") })
      ])
    );
  }

  container.append(
    el("section", { class: "group" }, [
      el("h2", { text: t("backup") }),
      el("div", { class: "card flush" }, [
        el("div", { class: "list" }, [
          el("button", { class: "list-action", type: "button", text: t("exportBackup"), onclick: exportBackup }),
          el("button", { class: "list-action", type: "button", text: t("importBackup"), onclick: pickBackup })
        ])
      ]),
      syncNote()
    ])
  );
}
