import { el, icon, clear, toast, confirmAction, switchInput, sortable, swipeAction, promptSheet } from "../dom.js";
import { exportData, planImport, applyImport, groupOrder, groupName, groupSize, setGroupOrder, defaultGroups, resetGroups, addGroup, deleteGroup } from "../store.js";
import { t, language, languages, setLanguage, tn, tc } from "../i18n.js";
import { goBack } from "../router.js";
import { syncEvents, getSyncState, requestSync } from "../sync.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { pushSupported, pushEnabled, enablePush, disablePush } from "../push.js";

const barLead = document.getElementById("bar-lead");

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
    note.append(`${tc(pending, "unsynced")} `, el("button", { class: "note-action", type: "button", text: t("syncNow"), onclick: () => requestSync() }));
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
          ),
          el("a", { class: "list-item", href: "/settings/groups", "data-link": "" }, [el("span", { class: "grow", text: t("muscleGroups") }), icon("chevron")])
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

function confirmDelete(id, anchor) {
  const count = groupSize(id);
  return count === 0 || confirmAction(anchor, t("deleteGroup"), tc(count, "deleteGroupBody"), t("delete"));
}

function groupRow(id) {
  const content = el(
    "button",
    {
      class: "list-item",
      type: "button",
      onclick: async (event) => {
        if (event.target.closest(".drag-handle")) return;
        const count = groupSize(id);
        if (await confirmAction(row, groupName(id), count ? tc(count, "deleteGroupBody") : null, t("deleteGroup"))) deleteGroup(id);
      }
    },
    [el("span", { class: "grow", text: groupName(id) }), el("span", { class: "drag-handle" }, icon("grip"))]
  );
  const row = swipeAction(content, t("delete"), () => deleteGroup(id), (anchor) => confirmDelete(id, anchor));
  row.dataset.key = id;
  return row;
}

export function renderGroups(container) {
  barLead.append(el("button", { class: "bar-btn", type: "button", onclick: () => goBack("/settings") }, icon("back")));
  container.append(el("h1", { text: t("muscleGroups") }));
  const add = async () => {
    const name = await promptSheet(t("addGroup"), "", { placeholder: t("groupNamePlaceholder"), required: true });
    if (name) await addGroup(name);
  };
  container.append(
    el("section", { class: "group" }, [
      el("div", { class: "card flush" }, [
        sortable(el("div", { class: "list" }, groupOrder().map(groupRow)), setGroupOrder),
        el("button", { class: "list-action", type: "button", text: t("addGroup"), onclick: add })
      ]),
      el("p", { class: "tiny group-note", text: t("groupOrderNote") })
    ])
  );
  if (!defaultGroups()) {
    container.append(
      el("section", { class: "group" }, [
        el("div", { class: "card flush" }, [el("div", { class: "list" }, [el("button", { class: "list-action", type: "button", text: t("restoreGroups"), onclick: resetGroups })])])
      ])
    );
  }
}
