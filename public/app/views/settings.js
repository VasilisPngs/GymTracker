import { el, guarded, icon, iconButton } from "../dom.js";
import { confirmDialog, chooseDialog, promptDialog } from "../dialogs.js";
import { snackbar, switchInput, sortable, emptyState, pageHead, setFab } from "../ui.js";
import { exportData, planImport, applyImport, groupOrder, groupName, setGroupOrder, addGroup, renameGroup, groupNameTaken, deleteGroup, exercisesIn, historyCount } from "../store.js";
import { t, tn, tc, historyLoss, sentences } from "../i18n.js";
import { goBack } from "../router.js";
import { syncEvents, getSyncState, requestSync } from "../sync.js";
import { themeMode, themeModes, setTheme } from "../theme.js";
import { pushSupported, pushEnabled, enablePush, disablePush } from "../push.js";
import { resting, syncRestPush } from "../timer.js";

const barLead = document.getElementById("bar-lead");

const section = (title, content) => el("section", { class: "group" }, [title ? el("h2", { text: title }) : null, content]);

function choice(label, options, current, onPick) {
  const value = el("div", { class: "supporting", text: options.find((option) => option.value === current)?.label || "" });
  return el(
    "button",
    {
      class: "list-item action",
      type: "button",
      onclick: guarded(() =>
        chooseDialog(label, options, current, {
          onSelect: (next) => {
            if (next === current) return;
            current = next;
            value.textContent = options.find((option) => option.value === next).label;
            onPick(next);
          }
        })
      )
    },
    el("span", { class: "grow" }, [el("div", { text: label }), value])
  );
}

function save(file) {
  const url = URL.createObjectURL(file);
  const anchor = el("a", { href: url, download: file.name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const exportBackup = guarded(async () => {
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
  snackbar(t("backupExported"));
});

async function restore(file) {
  let payload = null;
  try {
    payload = JSON.parse(await file.text());
  } catch {}
  const plan = payload ? planImport(payload) : null;
  if (!plan) return snackbar(t("backupInvalid"));
  if (plan.entries.length === 0 && !plan.groups) return snackbar(t("backupNothingNew"));
  const { counts } = plan;
  const items = [["exercises", "exercise"], ["sets", "set"], ["programs", "program"], ["workouts", "workout"]].filter(([key]) => counts[key]).map(([key, noun]) => tn(counts[key], noun));
  if (items.length === 0) {
    const extraSets = plan.entries.filter((entry) => entry.table === "workout_sets").length;
    const extraItems = plan.entries.filter((entry) => entry.table === "program_exercises" || entry.table === "workout_exercises").length;
    if (extraSets) items.push(tn(extraSets, "set"));
    else if (extraItems) items.push(tn(extraItems, "exercise"));
  }
  const addedGroups = plan.groups ? plan.groups.order.length - groupOrder().length : 0;
  if (items.length === 0 && addedGroups > 0) {
    items.push(`${addedGroups} ${(addedGroups === 1 ? t("muscleGroup") : t("muscleGroups")).toLocaleLowerCase("el-GR")}`);
  }
  if (!(await confirmDialog(t("importBackup"), t("backupImportBody", { items: items.join(", ") }), t("importAction")))) return;
  await applyImport(plan);
  snackbar(t("backupImported"));
}

function pickBackup() {
  const input = el("input", {
    type: "file",
    name: "backup",
    accept: "application/json,.json",
    hidden: true,
    oncancel: () => input.remove(),
    onchange: () => {
      const file = input.files[0];
      input.remove();
      if (file) restore(file);
    }
  });
  document.body.append(input);
  input.click();
}

function syncRow(list) {
  const status = el("div", { class: "supporting" });
  const row = el("button", { class: "list-item action", type: "button", onclick: () => requestSync() }, [icon("sync"), el("span", { class: "grow" }, [el("div", { text: t("syncNow") }), status])]);
  const paint = () => {
    if (list.dataset.painted && !list.isConnected) return syncEvents.removeEventListener("state", paint);
    list.dataset.painted = "1";
    const { pending } = getSyncState();
    if (pending === 0) return row.remove();
    status.textContent = tc(pending, "unsynced");
    if (!row.isConnected) list.append(row);
  };
  syncEvents.addEventListener("state", paint);
  paint();
}

export function renderSettings(container) {
  container.dataset.title = t("settingsTitle");
  const themes = themeModes().map((mode) => ({ value: mode, label: t(`theme${mode[0].toUpperCase()}${mode.slice(1)}`) }));
  container.append(
    pageHead(t("settingsTitle")),
    section(
      t("preferences"),
      el("div", { class: "list" }, [
        choice(t("theme"), themes, themeMode(), setTheme),
        el("a", { class: "list-item action", href: "/settings/groups", "data-link": "" }, [el("span", { class: "grow", text: t("muscleGroups") })])
      ])
    )
  );

  if (pushSupported) {
    const alerts = switchInput(pushEnabled(), async (next) => {
      alerts.disabled = true;
      try {
        if (next) await enablePush();
        else await disablePush(resting());
        syncRestPush();
      } catch {
        snackbar(next && Notification.permission === "denied" ? t("notificationsBlocked") : t("notificationsFailed"));
      } finally {
        alerts.checked = pushEnabled();
        alerts.disabled = false;
      }
    });
    container.append(
      section(
        t("notifications"),
        el("div", { class: "list" }, el("label", { class: "list-item" }, [el("span", { class: "grow" }, [el("div", { text: t("restAlerts") }), el("div", { class: "supporting", text: t("restAlertsNote") })]), alerts]))
      )
    );
  }

  const backups = el("div", { class: "list" }, [
    el("button", { class: "list-item action", type: "button", onclick: exportBackup }, [icon("download"), el("span", { class: "grow", text: t("exportBackup") })]),
    el("button", { class: "list-item action", type: "button", onclick: pickBackup }, [icon("upload"), el("span", { class: "grow", text: t("importBackup") })])
  ]);
  syncRow(backups);
  container.append(section(t("backup"), backups));
}

async function confirmDelete(id) {
  const rows = exercisesIn(id);
  if (rows.length === 0) return true;
  const body = sentences([tc(rows.length, "deleteGroupBody"), historyLoss(historyCount(rows.map((row) => row.id)))]);
  return confirmDialog(t("deleteGroup"), body, t("delete"));
}

const rename = guarded(async (id) => {
  const name = await promptDialog(t("rename"), groupName(id), { label: t("namePlaceholder"), required: true, invalid: (next) => groupNameTaken(next, id) });
  if (name) await renameGroup(id, name);
});

function groupRow(id, count) {
  return el("div", { class: "list-item manage", "data-key": id }, [
    count > 1 ? el("button", { class: "drag-handle", type: "button", ariaLabel: t("moveNamed", { name: groupName(id) }), ariaHasPopup: "menu", ariaExpanded: "false" }, icon("grip")) : null,
    el("button", { class: "grow", type: "button", text: groupName(id), onclick: () => rename(id) }),
    iconButton(
      "trash",
      t("deleteNamed", { name: groupName(id) }),
      guarded(async () => {
        if (await confirmDelete(id)) await deleteGroup(id);
      })
    )
  ]);
}

export function renderGroups(container) {
  const create = guarded(async () => {
    const name = await promptDialog(t("addGroup"), "", { label: t("namePlaceholder"), action: t("add"), required: true, invalid: (next) => groupNameTaken(next) });
    if (name) await addGroup(name);
  });
  barLead.append(iconButton("back", t("back"), () => goBack("/settings")));
  container.dataset.title = t("muscleGroups");
  container.append(pageHead(t("muscleGroups")));
  const groups = groupOrder();
  if (groups.length) {
    setFab({ icon: "add", label: t("addGroup"), onClick: create });
    container.append(section(null, sortable(el("div", { class: "list" }, groups.map((id) => groupRow(id, groups.length))), setGroupOrder)));
    return;
  }
  const state = emptyState("tag", t("noGroups"), null, el("button", { class: "btn", type: "button", text: t("addGroup"), onclick: create }));
  state.classList.add("page");
  container.append(state);
}
