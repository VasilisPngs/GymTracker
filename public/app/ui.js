import { formatter, t } from "./i18n.js";
import { el, icon, uid, announce, rootMotion, TOUCH_SLOP, DISMISS_DISTANCE, DISMISS_VELOCITY } from "./dom.js";
import { popMenu } from "./dialogs.js";

export function sortable(list, onSort) {
  const keyed = () => [...list.children].filter((child) => child.dataset.key);
  let dragged = null;
  let sortTimer = 0;
  let flushSort = null;
  let activeDrag = false;
  const flush = () => {
    if (!flushSort) return;
    const run = flushSort;
    flushSort = null;
    run();
  };
  list.addEventListener("click", (event) => {
    const handle = event.target.closest(".drag-handle");
    if (!handle) return;
    if (dragged === handle) {
      dragged = null;
      return;
    }
    const rows = keyed();
    const row = rows.find((child) => child.contains(handle));
    const from = rows.indexOf(row);
    if (from < 0) return;
    const move = (to) => {
      const keys = rows.map((node) => node.dataset.key);
      keys.splice(to, 0, keys.splice(from, 1)[0]);
      onSort(keys);
    };
    popMenu(handle, [
      [
        { icon: "arrowUp", label: t("moveUp"), disabled: from === 0, onSelect: () => move(from - 1) },
        { icon: "arrowDown", label: t("moveDown"), disabled: from === rows.length - 1, onSelect: () => move(from + 1) }
      ]
    ]);
  });
  list.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".drag-handle");
    if (!handle || event.button > 0 || activeDrag) return;
    event.preventDefault();
    flush();
    dragged = null;
    const rows = keyed();
    const row = rows.find((child) => child.contains(handle));
    const from = rows.indexOf(row);
    if (from < 0) return;
    activeDrag = true;
    const gap = parseFloat(getComputedStyle(list).rowGap || 0);
    const boxes = rows.map((item) => item.getBoundingClientRect());
    const step = boxes[from].height + gap;
    const minDy = boxes[0].top - boxes[from].top;
    const maxDy = boxes[rows.length - 1].bottom - boxes[from].bottom;
    const startY = event.clientY;
    const startScroll = scrollY;
    let pointerY = startY;
    let to = from;
    let frame = 0;
    let started = false;
    const offset = () => Math.max(minDy, Math.min(maxDy, pointerY - startY + scrollY - startScroll));
    const targetIndex = (dy) => {
      const center = boxes[from].top + boxes[from].height / 2 + dy;
      let index = from;
      if (dy > 0) {
        for (let i = from + 1; i < rows.length; i += 1) {
          if (center > boxes[i].top + boxes[i].height / 2) index = i;
        }
      } else if (dy < 0) {
        for (let i = from - 1; i >= 0; i -= 1) {
          if (center < boxes[i].top + boxes[i].height / 2) index = i;
        }
      }
      return index;
    };
    const layout = () => {
      const dy = offset();
      to = targetIndex(dy);
      row.style.transform = `translateY(${dy}px)`;
      rows.forEach((other, position) => {
        if (other === row) return;
        const shift = position > from && position <= to ? -step : position < from && position >= to ? step : 0;
        other.style.transform = shift ? `translateY(${shift}px)` : "";
      });
    };
    const edge = () => {
      const topBar = document.querySelector(".topbar")?.getBoundingClientRect().bottom || 0;
      const navBar = matchMedia("(width < 600px)").matches ? document.querySelector(".navbar")?.getBoundingClientRect().height || 0 : 0;
      const band = Math.min(step, Math.max(0, (innerHeight - topBar - navBar) / 3));
      const top = topBar + band;
      const bottom = innerHeight - navBar - band;
      const speed = pointerY < top ? pointerY - top : pointerY > bottom ? pointerY - bottom : 0;
      if (speed) {
        scrollBy(0, speed / 4);
        layout();
      }
      frame = requestAnimationFrame(edge);
    };
    const move = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      if (!row.isConnected) return end({ type: "pointercancel" });
      pointerY = moveEvent.clientY;
      if (!started) {
        if (Math.abs(pointerY - startY) < TOUCH_SLOP) return;
        started = true;
        list.classList.add("sorting");
        row.classList.add("dragging");
        frame = requestAnimationFrame(edge);
      }
      layout();
    };
    const end = (endEvent) => {
      if (endEvent.pointerId !== undefined && endEvent.pointerId !== event.pointerId) return;
      if (!activeDrag) return;
      activeDrag = false;
      const cancelled = endEvent.type === "pointercancel" || endEvent.type === "lostpointercapture";
      dragged = started ? handle : null;
      if (dragged) setTimeout(() => {
        if (dragged === handle) dragged = null;
      }, 0);
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.removeEventListener("lostpointercapture", end);
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      if (!started) return;
      const committed = !cancelled && to !== from;
      const visualTop = row.getBoundingClientRect().top;
      list.classList.add("settling");
      for (const other of rows) other.style.removeProperty("transform");
      if (committed) list.insertBefore(row, to > from ? rows[to].nextSibling : rows[to]);
      const delta = visualTop - row.getBoundingClientRect().top;
      if (delta) row.style.transform = `translateY(${delta}px)`;
      row.getBoundingClientRect();
      list.classList.remove("settling");
      row.classList.remove("dragging");
      row.style.removeProperty("transform");
      flushSort = () => {
        clearTimeout(sortTimer);
        sortTimer = 0;
        list.classList.remove("sorting");
        if (committed) onSort(keyed().map((node) => node.dataset.key));
        list.dispatchEvent(new Event("swipeend", { bubbles: true }));
      };
      sortTimer = setTimeout(flush, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 360);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("lostpointercapture", end);
  });
  return list;
}

export function emptyState(symbol, title, message, action) {
  return el("div", { class: "empty" }, [icon(symbol), el("strong", { text: title }), message ? el("p", { text: message }) : null, action]);
}

export function notFound(title) {
  const state = emptyState("dumbbell", title, t("removedElsewhere"));
  state.classList.add("page");
  return state;
}

export function switchInput(checked, onChange) {
  let drag = null;
  let swallow = false;
  const finish = (commit) => {
    if (!drag) return;
    const { id, moved, offset, ac } = drag;
    drag = null;
    ac.abort();
    if (input.hasPointerCapture(id)) input.releasePointerCapture(id);
    input.classList.remove("dragging");
    input.style.removeProperty("--switch-x");
    if (!moved) return;
    swallow = true;
    setTimeout(() => {
      swallow = false;
    }, 0);
    if (!commit) return;
    const next = offset >= 10;
    if (next === input.checked) return;
    input.checked = next;
    onChange(next);
  };
  const input = el("input", {
    type: "checkbox",
    class: "switch",
    role: "switch",
    name: "enabled",
    checked,
    onclick: (event) => {
      if (!swallow) return;
      swallow = false;
      event.preventDefault();
    },
    onchange: (event) => onChange(event.target.checked),
    onpointerdown: (event) => {
      if (event.button !== 0 || input.disabled) return;
      finish(false);
      const ac = new AbortController();
      const base = input.checked ? 20 : 0;
      drag = { id: event.pointerId, startX: event.clientX, base, offset: base, moved: false, ac };
      addEventListener(
        "pointerup",
        (endEvent) => {
          if (drag && endEvent.pointerId === drag.id) finish(true);
        },
        { signal: ac.signal }
      );
      addEventListener(
        "pointercancel",
        (endEvent) => {
          if (drag && endEvent.pointerId === drag.id) finish(false);
        },
        { signal: ac.signal }
      );
    },
    onpointermove: (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (event.pointerType === "mouse" && !(event.buttons & 1)) return finish(false);
      const dx = event.clientX - drag.startX;
      if (!drag.moved) {
        if (Math.abs(dx) <= 4) return;
        drag.moved = true;
        input.setPointerCapture(drag.id);
        input.classList.add("dragging");
      }
      drag.offset = Math.min(20, Math.max(0, drag.base + dx));
      input.style.setProperty("--switch-x", `${drag.offset}px`);
    },
    onlostpointercapture: () => finish(false)
  });
  return input;
}

export function swipeAction(content, symbol, onAction) {
  const wrap = el("div", { class: "swipe" }, [el("div", { class: "swipe-background" }, icon(symbol)), content]);
  let offset = 0;
  let start = null;
  let dragging = false;
  let dismissing = false;
  let swallow = false;
  let snapTimer = 0;
  let samples = [];
  const rest = () => {
    clearTimeout(snapTimer);
    snapTimer = 0;
    wrap.classList.remove("swiping");
    wrap.dispatchEvent(new Event("swipeend", { bubbles: true }));
  };
  const move = (x, animate) => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = offset;
    offset = x;
    clearTimeout(snapTimer);
    snapTimer = 0;
    content.style.transition = animate && !reduced ? "" : "none";
    content.style.transform = x ? `translateX(${x}px)` : "";
    wrap.classList.toggle("armed", x <= -DISMISS_DISTANCE);
    if (x !== 0 || (!animate && !reduced)) {
      wrap.classList.add("swiping");
    } else if (from === 0 || reduced) {
      rest();
    } else {
      snapTimer = setTimeout(() => {
        if (offset === 0 && !dismissing) rest();
      }, 500);
    }
  };
  const dismiss = async () => {
    if (dismissing) return;
    dismissing = true;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    move(-wrap.offsetWidth, !reduced);
    const collapse = [
      wrap.animate([{ height: `${wrap.offsetHeight}px` }, { height: "0px" }], reduced ? { duration: 0, fill: "forwards" } : { ...rootMotion("--md-default-spatial"), delay: 120, fill: "forwards" }),
      wrap.animate([{ opacity: 1 }, { opacity: 0 }], reduced ? { duration: 0, fill: "forwards" } : { ...rootMotion("--md-default-effects"), delay: 120, fill: "forwards" })
    ];
    await Promise.all(collapse.map((animation) => animation.finished)).catch(() => {});
    if (!wrap.isConnected) return;
    let ok = false;
    try {
      ok = (await onAction()) !== false;
    } catch {}
    if (ok) {
      wrap.classList.remove("swiping");
      wrap.dispatchEvent(new Event("swipeend", { bubbles: true }));
      return;
    }
    dismissing = false;
    for (const animation of collapse) animation.cancel();
    move(0, true);
  };
  const onSettle = (event) => {
    if (event.target === content && offset === 0 && !dismissing) rest();
  };
  content.addEventListener("transitionend", onSettle);
  content.addEventListener("transitioncancel", onSettle);
  wrap.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || offset !== 0 || dismissing) return;
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    dragging = false;
  });
  wrap.addEventListener("pointermove", (event) => {
    if (!start || event.pointerId !== start.id || dismissing) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) start = null;
      if (!start || Math.abs(dx) < 10) return;
      dragging = true;
      samples = [];
      wrap.setPointerCapture(event.pointerId);
    }
    samples.push({ x: event.clientX, t: event.timeStamp });
    while (samples.length > 2 && event.timeStamp - samples[0].t > 100) samples.shift();
    move(Math.min(0, dx), false);
  });
  const release = (event) => {
    if (!start || event.pointerId !== start.id) return;
    start = null;
    if (wrap.hasPointerCapture(event.pointerId)) wrap.releasePointerCapture(event.pointerId);
    if (!dragging) return;
    dragging = false;
    swallow = true;
    setTimeout(() => {
      swallow = false;
    }, 0);
    const first = samples[0];
    const last = samples[samples.length - 1];
    const speed = last && last.t > first.t ? ((last.x - first.x) / (last.t - first.t)) * 1000 : 0;
    samples = [];
    if (event.type === "pointerup" && (speed <= -DISMISS_VELOCITY || (speed < DISMISS_VELOCITY && offset <= -DISMISS_DISTANCE))) return dismiss();
    move(0, true);
  };
  wrap.addEventListener("pointerup", release);
  wrap.addEventListener("pointercancel", release);
  wrap.addEventListener("lostpointercapture", release);
  wrap.addEventListener(
    "click",
    (event) => {
      if (!swallow && offset === 0 && !dismissing) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );
  return wrap;
}

export function setIndex(index, onDelete) {
  const text = String(index + 1);
  if (!onDelete) return el("span", { class: "set-index", text });
  return el("button", { class: "set-index", type: "button", text, ariaLabel: t("setNumber", { n: text }), ariaHasPopup: "menu", ariaExpanded: "false", onclick: (event) => popMenu(event.currentTarget, [[{ icon: "trash", label: t("deleteSet"), onSelect: onDelete }]]) });
}

export const filterChip = (label, selected, onClick) => el("button", { class: selected ? "chip on" : "chip", type: "button", ariaPressed: String(selected), onclick: onClick }, [selected ? icon("check") : null, label]);

export function chipStrip(chips) {
  const strip = el("div", { class: "chips" }, chips);
  requestAnimationFrame(() => {
    const pressed = strip.querySelector(".chip.on");
    if (!pressed) return;
    const over = pressed.getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (over > 0) strip.scrollLeft += over + 32;
  });
  return strip;
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export function pageHead(title, subtitle) {
  return el("header", { class: "page-head" }, [
    el("h1", { class: "page-title", text: title }),
    subtitle ? el("p", { class: "page-subtitle", text: subtitle }) : null
  ]);
}

export function setFab(spec) {
  const host = document.getElementById("fab-host");
  if (!spec) return host.replaceChildren();
  const { icon: symbol, label, onClick, extended = false } = spec;
  host.replaceChildren(
    el(
      "button",
      {
        class: extended ? "fab extended" : "fab",
        type: "button",
        ariaLabel: label,
        onclick: onClick
      },
      [icon(symbol), el("span", { class: "fab-label", ariaHidden: "true", text: label })]
    )
  );
}

let persistentBar = null;
let snackbarTimer = 0;
let snackbarRun = 0;
let snackbarActive = false;

function showBar(node) {
  const host = document.getElementById("snackbar-host");
  if (host.matches(":popover-open")) host.hidePopover();
  host.replaceChildren(node);
  host.showPopover();
}

function buildBar(message, action, onAction, extra = {}) {
  if (!action) return el("div", { class: "snackbar", text: message, ...extra });
  return el("div", { class: "snackbar", role: "alert", ...extra }, [el("span", { text: message }), el("button", { class: "btn text", type: "button", text: action, onclick: onAction })]);
}

function restorePersistent() {
  const host = document.getElementById("snackbar-host");
  if (persistentBar) return showBar(buildBar(persistentBar.message, persistentBar.action, persistentBar.onAction));
  if (!host.children.length && host.matches(":popover-open")) host.hidePopover();
}

export function persistentSnackbar(message, action, onAction) {
  const host = document.getElementById("snackbar-host");
  if (!message) {
    if (!persistentBar) return;
    persistentBar = null;
    if (!snackbarActive) {
      host.replaceChildren();
      if (host.matches(":popover-open")) host.hidePopover();
    }
    return;
  }
  const changed = !persistentBar || persistentBar.message !== message || persistentBar.action !== action;
  persistentBar = { message, action, onAction };
  if (!changed) return;
  if (!snackbarActive) showBar(buildBar(message, action, onAction));
  announce(message);
}

export function snackbar(message, action, onAction) {
  clearTimeout(snackbarTimer);
  snackbarTimer = 0;
  const run = ++snackbarRun;
  snackbarActive = true;
  let remaining = action ? 6000 : 4000;
  let started = 0;
  let paused = false;
  let done = false;
  const drop = () => {
    if (run !== snackbarRun) return;
    node.remove();
    snackbarTimer = 0;
    snackbarActive = false;
    restorePersistent();
  };
  const dismiss = () => {
    if (done || run !== snackbarRun) return false;
    done = true;
    clearTimeout(snackbarTimer);
    snackbarTimer = 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      drop();
      return true;
    }
    node.classList.add("leaving");
    node.addEventListener("transitionend", drop, { once: true });
    setTimeout(drop, 600);
    return true;
  };
  const schedule = () => {
    if (paused || run !== snackbarRun) return;
    started = Date.now();
    snackbarTimer = setTimeout(dismiss, remaining);
  };
  const pause = () => {
    if (paused || !snackbarTimer) return;
    paused = true;
    clearTimeout(snackbarTimer);
    snackbarTimer = 0;
    remaining = Math.max(800, remaining - (Date.now() - started));
  };
  const resume = () => {
    if (!paused || node.classList.contains("leaving")) return;
    paused = false;
    schedule();
  };
  const node = buildBar(
    message,
    action,
    () => {
      if (dismiss()) onAction?.();
    },
    action ? { onpointerenter: pause, onpointerleave: resume, onfocusin: pause, onfocusout: resume } : {}
  );
  showBar(node);
  announce(message);
  schedule();
}

export function selectField(label, text, onClick) {
  const value = el("span", { class: "select-value", id: uid(), text });
  const caption = el("span", { id: uid(), text: label });
  const field = el("div", { class: text ? "field select filled" : "field select" }, [
    el("button", { class: "select-button", type: "button", ariaHasPopup: "dialog", "aria-labelledby": `${caption.id} ${value.id}`, onclick: onClick }, [value, icon("dropdown")]),
    caption
  ]);
  field.show = (next) => {
    value.textContent = next;
    field.classList.toggle("filled", Boolean(next));
  };
  return field;
}

const readDuration = (raw) => {
  if (!raw.includes(":")) return Math.round(Number(raw));
  const parts = raw.split(":");
  if (parts.length > 3 || parts.some((part) => part.trim() === "" || !Number.isFinite(Number(part)) || Number(part) < 0)) return NaN;
  const values = parts.map(Number);
  const total = values.length === 3 ? values[0] * 3600 + values[1] * 60 + values[2] : values[0] * 60 + values[1];
  return Math.round(total);
};

export function stepper(value, step, min, onCommit, options = {}) {
  const show = (next) => (next === null || next === undefined ? "" : options.duration ? formatDuration(next) : formatter(Intl.NumberFormat, { maximumFractionDigits: 2, useGrouping: false }).format(next));
  const read = (raw) => (options.duration ? readDuration(raw) : options.decimal ? Math.round(Number(raw) * 100) / 100 : Math.round(Number(raw)));
  const clamp = (next) => Math.max(min, options.max === undefined ? next : Math.min(options.max, next));
  let current = value === null || value === undefined ? null : value;
  let dirty = false;
  const flush = () => {
    if (!dirty) return;
    dirty = false;
    const raw = input.value.replace(",", ".").trim();
    if (raw === "") {
      if (options.required) {
        input.value = show(current);
        return;
      }
      if (current !== null) {
        current = null;
        onCommit(null);
      }
      input.value = "";
      return;
    }
    const parsed = read(raw);
    if (!Number.isFinite(parsed)) {
      input.value = show(current);
      return;
    }
    const next = clamp(parsed);
    input.value = show(next);
    if (next !== current) {
      current = next;
      onCommit(next);
    }
  };
  const input = el("input", {
    type: "text",
    name: "value",
    inputMode: options.decimal ? "decimal" : "numeric",
    placeholder: options.duration ? "0:00" : "–",
    value: show(current),
    oninput: () => {
      dirty = true;
    },
    onkeydown: (event) => {
      if (event.key === "Enter") input.blur();
    },
    onchange: flush,
    onblur: flush,
    ariaLabel: options.label,
    onfocus: (event) => event.target.select()
  });
  const bump = (delta) => {
    flush();
    const next = clamp(Math.round(((current || 0) + delta) * 100) / 100);
    if (next === current) return;
    current = next;
    dirty = false;
    input.value = show(next);
    onCommit(next);
  };
  return el("div", { class: "stepper", role: "group", ariaLabel: options.label }, [el("button", { type: "button", ariaLabel: t("decrease"), onclick: () => bump(-step) }, icon("minus")), input, el("button", { type: "button", ariaLabel: t("increase"), onclick: () => bump(step) }, icon("add"))]);
}
