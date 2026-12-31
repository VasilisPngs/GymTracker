import { t } from "./i18n.js";
import { el, append, icon, uid, TOUCH_SLOP, DISMISS_DISTANCE, DISMISS_VELOCITY } from "./dom.js";

let lockedAt = null;

function lockPage() {
  if (lockedAt !== null) return;
  const app = document.getElementById("app");
  const box = app.getBoundingClientRect();
  lockedAt = scrollY;
  document.documentElement.classList.add("locked");
  Object.assign(app.style, { position: "fixed", top: `${box.top}px`, left: "0", right: "0" });
}

function unlockPage() {
  if (lockedAt === null) return;
  const app = document.getElementById("app");
  const top = lockedAt;
  lockedAt = null;
  for (const property of ["position", "top", "left", "right"]) app.style.removeProperty(property);
  document.documentElement.classList.remove("locked");
  scrollTo({ top, behavior: "instant" });
  dispatchEvent(new Event("pageunlocked"));
}

let openMenu = null;

export function closeDialogs() {
  const host = document.getElementById("dialog-host");
  if (openMenu && openMenu.matches(":popover-open")) openMenu.hidePopover();
  for (const trigger of document.querySelectorAll('[aria-expanded="true"]')) trigger.ariaExpanded = "false";
  const dialogs = host.querySelectorAll("dialog");
  for (const dialog of dialogs) {
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  unlockPage();
  if (dialogs.length && !document.querySelector("dialog[open]:not(.retint)")) dispatchEvent(new Event("dialogclosed"));
}

function modal(dialog, onClose, ready) {
  const host = document.getElementById("dialog-host");
  const keyboard = Boolean(document.activeElement?.matches(":focus-visible:not(input, textarea)"));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    const active = document.activeElement;
    if (active && dialog.contains(active) && ["INPUT", "TEXTAREA"].includes(active.tagName)) active.blur();
    dialog.classList.add("closing");
    const finish = () => {
      if (!dialog.isConnected) return;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (!document.querySelector("dialog[open]:not(.retint)")) dispatchEvent(new Event("dialogclosed"));
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
    } else {
      dialog.addEventListener("transitionend", (event) => {
        if (event.target === dialog && !event.pseudoElement) finish();
      });
      setTimeout(finish, 500);
    }
    if (!host.querySelector("dialog:not(.closing)")) unlockPage();
    if (onClose) onClose();
  };
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", close);
  ready(close);
  const heading = dialog.querySelector("h2");
  if (heading) {
    heading.id ||= uid();
    dialog.setAttribute("aria-labelledby", heading.id);
  }
  host.append(dialog);
  lockPage();
  dialog.showModal();
  const field = dialog.querySelector("input:not([type=radio]), textarea");
  const first = keyboard && dialog.querySelector("input[type=radio]:checked, button:not(:disabled), [href]");
  (field ? (matchMedia("(pointer: fine)").matches ? field : dialog) : first || dialog).focus();
}

function dragToClose(sheet, close) {
  let drag = null;
  const settle = () => {
    sheet.style.removeProperty("transition");
    sheet.style.removeProperty("transform");
  };
  sheet.addEventListener(
    "touchstart",
    (event) => {
      if (drag && drag.active) settle();
      drag = event.touches.length === 1 ? { y: event.touches[0].clientY, dy: 0, samples: [], active: false } : null;
    },
    { passive: true }
  );
  sheet.addEventListener(
    "touchmove",
    (event) => {
      if (!drag) return;
      const dy = event.touches[0].clientY - drag.y;
      if (!drag.active) {
        if (sheet.scrollTop > 0 || dy < -TOUCH_SLOP) drag = null;
        if (!drag || dy < TOUCH_SLOP) return;
        drag.active = true;
        sheet.style.transition = "none";
      }
      event.preventDefault();
      drag.dy = Math.max(0, dy);
      drag.samples.push({ y: drag.dy, t: event.timeStamp });
      while (drag.samples.length > 2 && event.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
      sheet.style.transform = `translateY(${drag.dy}px)`;
    },
    { passive: false }
  );
  const release = (event) => {
    if (!drag || !drag.active) {
      drag = null;
      return;
    }
    const { dy, samples } = drag;
    drag = null;
    samples.push({ y: dy, t: event.timeStamp });
    while (samples.length > 2 && event.timeStamp - samples[0].t > 100) samples.shift();
    const first = samples[0];
    const last = samples[samples.length - 1];
    const speed = last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0;
    settle();
    if (speed >= DISMISS_VELOCITY || (speed > -DISMISS_VELOCITY && dy >= DISMISS_DISTANCE)) close();
  };
  sheet.addEventListener("touchend", release);
  sheet.addEventListener("touchcancel", () => {
    if (drag && drag.active) settle();
    drag = null;
  });
}

export function openSheet(build) {
  const handle = el("button", { class: "sheet-handle", type: "button", ariaLabel: t("close") });
  const dialog = el("dialog", { class: "sheet", tabIndex: -1, closedBy: "any" }, handle);
  modal(dialog, null, (close) => {
    dragToClose(dialog, close);
    handle.addEventListener("click", close);
    append(dialog, build(close));
  });
}

export function openDialog(build, onClose, role = null) {
  const dialog = el("dialog", { class: "dialog", tabIndex: -1, role, closedBy: "any" });
  modal(dialog, onClose, (close) => append(dialog, build(close)));
}

const dialogActions = (buttons) => el("div", { class: "dialog-actions" }, buttons);

const textButton = (label, props = {}) => el("button", { class: "btn text", type: "button", text: label, ...props });

export function promptDialog(title, value, { label, action = t("save"), required, invalid, multiline } = {}) {
  return new Promise((resolve) => {
    let answer = null;
    openDialog(
      (close) => {
        const done = textButton(action, { type: "submit" });
        const input = multiline
          ? el("textarea", { name: "value", value: value || "", placeholder: " " })
          : el("input", { type: "text", name: "value", autocomplete: "off", value: value || "", placeholder: " ", enterKeyHint: "done" });
        const initial = (value || "").trim();
        const check = () => {
          const next = input.value.trim();
          done.disabled = next === initial || (required && !next) || Boolean(invalid && invalid(next));
        };
        input.addEventListener("input", check);
        check();
        return el(
          "form",
          {
            onsubmit: (event) => {
              event.preventDefault();
              if (done.disabled) return;
              answer = input.value.trim();
              close();
            }
          },
          [el("h2", { text: title }), el("label", { class: "field" }, [input, el("span", { text: label })]), dialogActions([textButton(t("cancel"), { onclick: close }), done])]
        );
      },
      () => resolve(answer)
    );
  });
}

export function confirmDialog(title, message, action) {
  return new Promise((resolve) => {
    let answer = false;
    openDialog(
      (close) => [
        el("h2", { text: title }),
        el("p", { text: message }),
        dialogActions([
          textButton(t("cancel"), { onclick: close }),
          textButton(action, {
            onclick: () => {
              answer = true;
              close();
            }
          })
        ])
      ],
      () => resolve(answer),
      "alertdialog"
    );
  });
}

export function chooseDialog(title, options, current, { onSelect } = {}) {
  return new Promise((resolve) => {
    let selected = current === undefined ? null : current;
    let answer = null;
    const heading = el("h2", { id: uid(), text: title });
    openDialog(
      (close) => {
        const confirm = onSelect ? null : textButton(t("ok"), { disabled: selected === null || selected === current, onclick: () => { answer = selected; close(); } });
        const list = el(
          "div",
          {
            class: "choices",
            role: "radiogroup",
            "aria-labelledby": heading.id,
            onkeydown: onSelect
              ? null
              : (event) => {
                  if (event.key !== "Enter" || confirm.disabled) return;
                  event.preventDefault();
                  answer = selected;
                  close();
                }
          },
          options.map((option) => {
            const input = el("input", {
              type: "radio",
              class: "radio",
              name: "choice",
              checked: option.value === selected,
              onchange: () => {
                selected = option.value;
                if (onSelect) onSelect(selected);
                else confirm.disabled = selected === null || selected === current;
              }
            });
            return el("label", { class: "choice" }, [input, el("span", { text: option.label })]);
          })
        );
        return [heading, list, dialogActions(onSelect ? [textButton(t("ok"), { onclick: close })] : [textButton(t("cancel"), { onclick: close }), confirm])];
      },
      () => resolve(answer)
    );
  });
}

function menuItem(item, close) {
  return el("button", { class: "menu-item", type: "button", role: "menuitem", disabled: item.disabled, onclick: () => close(item.onSelect) }, [
    item.icon ? icon(item.icon) : null,
    el("span", { class: "menu-label" }, [el("span", { text: item.label }), item.detail ? el("span", { class: "menu-detail", text: item.detail }) : null])
  ]);
}

export function popMenu(anchor, sections) {
  if (openMenu && openMenu.matches(":popover-open")) openMenu.hidePopover();
  const keyboard = anchor.matches(":focus-visible");
  let pending = null;
  const close = (after) => {
    pending = after || null;
    if (menu.matches(":popover-open")) menu.hidePopover();
  };
  const menu = el(
    "div",
    {
      class: anchor.matches(".icon-btn") ? "menu end" : "menu",
      popover: "auto",
      role: "menu",
      tabIndex: -1,
      ariaLabel: anchor.ariaLabel || anchor.textContent,
      ontoggle: (event) => {
        if (event.newState !== "closed") return;
        anchor.ariaExpanded = "false";
        if (openMenu === menu) openMenu = null;
        menu.remove();
        if (pending) {
          const run = pending;
          pending = null;
          run();
        }
      },
      onkeydown: (event) => {
        if (event.key === "Tab") {
          event.preventDefault();
          return close();
        }
        const items = [...menu.querySelectorAll(".menu-item:not(:disabled)")];
        const index = items.indexOf(document.activeElement);
        const next = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: items.length - 1 }[event.key];
        if (next === undefined || !items.length) return;
        event.preventDefault();
        items[index < 0 ? 0 : (next + items.length) % items.length].focus();
      }
    },
    sections.map((items) => el("div", { class: "menu-section", role: "none" }, items.map((item) => menuItem(item, close))))
  );
  openMenu = menu;
  document.body.append(menu);
  anchor.ariaExpanded = "true";
  menu.showPopover({ source: anchor });
  ((keyboard && menu.querySelector(".menu-item:not(:disabled)")) || menu).focus();
}
