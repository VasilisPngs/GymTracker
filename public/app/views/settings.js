import { el, icon, toast, confirmAction, switchInput, sortable, swipeAction, promptSheet, editMode, setEditMode, editHide } from "../dom.js";
import { exportData, planImport, applyImport, groupOrder, groupName, setGroupOrder, addGroup, renameGroup, groupNameTaken, deleteGroup, exercisesIn, historyCount } from "../store.js";
import { t, language, languages, setLanguage, tn, tc, historyLoss, formatter } from "../i18n.js";
import { watchBars } from "../shell.js";
import { goBack } from "../router.js";
import { syncEvents, getSyncState, requestSync } from "../sync.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { pushSupported, pushEnabled, enablePush, disablePush } from "../push.js";

const barLead = document.getElementById("bar-lead");
const barActions = document.getElementById("bar-actions");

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
  const file = new File([JSON.stringify(payload, null, 2)], `gymtracker-${payload.exportedAt.slice(0, 10)}.json`, { type: "application/json" });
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
  const items = [["exercises", "exercise"], ["sets", "set"], ["programs", "program"], ["workouts", "workout"]].filter(([key]) => counts[key]).map(([key, noun]) => tn(counts[key], noun));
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
    if (pending === 0) return note.replaceChildren();
    note.replaceChildren(`${tc(pending, "unsynced")} `, el("button", { class: "note-action", type: "button", text: t("syncNow"), onclick: () => requestSync() }));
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
                el("option", { value: code, text: formatter(Intl.DisplayNames, { type: "language" }, code).of(code), selected: code === language() })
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
  const rows = exercisesIn(id);
  if (rows.length === 0) return true;
  const body = [tc(rows.length, "deleteGroupBody"), historyLoss(historyCount(rows.map((row) => row.id)))].filter(Boolean).join(" ");
  return confirmAction(anchor, t("deleteGroup"), body, t("delete"));
}

async function rename(id) {
  const name = await promptSheet(t("rename"), groupName(id), { placeholder: t("namePlaceholder"), required: true, invalid: (next) => groupNameTaken(next, id) });
  if (name) await renameGroup(id, name);
}

function groupRow(id) {
  const open = (event) => {
    if (editMode() && !event.target.closest(".edit-remove, .drag-handle")) rename(id);
  };
  const content = el("div", { class: "list-item", onclick: open }, [
    el("button", { class: "edit-remove", type: "button", onclick: () => row.reveal() }),
    el("span", { class: "grow", text: groupName(id) }),
    el("span", { class: "drag-handle" }, icon("grip"))
  ]);
  const row = swipeAction(content, t("delete"), () => deleteGroup(id), (anchor) => confirmDelete(id, anchor));
  row.dataset.key = id;
  return row;
}

export function renderGroups(container) {
  const back = el("button", { class: "bar-btn", type: "button", onclick: () => goBack("/settings") }, icon("back"));
  const apply = (on) => {
    setEditMode(container, on);
    back.classList.toggle("concealed", on);
    barActions.replaceChildren(
      on
        ? el("button", { class: "bar-btn primary", type: "button", onclick: () => apply(false) }, icon("check"))
        : el("button", { class: "bar-btn label", type: "button", text: t("edit"), onclick: () => apply(true) })
    );
    watchBars();
  };
  barLead.append(back);
  container.dataset.title = t("muscleGroups");
  const add = async () => {
    const name = await promptSheet(t("addGroup"), "", { placeholder: t("namePlaceholder"), required: true });
    if (name) await addGroup(name);
  };
  container.append(
    el("section", { class: "group" }, el("div", { class: "card flush" }, sortable(el("div", { class: "list editable" }, groupOrder().map(groupRow)), setGroupOrder))),
    editHide(el("section", { class: "group" }, el("div", { class: "card flush" }, el("button", { class: "list-action", type: "button", text: t("addGroup"), onclick: add }))))
  );
  apply(editMode());
}
