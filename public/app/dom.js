import { formatter, t } from "./i18n.js";

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (value === false && typeof node[key] !== "boolean") continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false || child === "") continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function guarded(action) {
  let running = false;
  return async (...args) => {
    if (running) return;
    running = true;
    try {
      await action(...args);
    } finally {
      running = false;
    }
  };
}

export function svg(tag, props = {}, children = []) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  for (const child of [].concat(children)) node.append(child);
  return node;
}

const ICONS = {
  check: "m382-354 339-339q12-12 28-12t28 12q12 12 12 28.5T777-636L410-268q-12 12-28 12t-28-12L182-440q-12-12-11.5-28.5T183-497q12-12 28.5-12t28.5 12l142 143Z",
  close: "M480-424 284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l196 196 196-196q11-11 28-11t28 11q11 11 11 28t-11 28L536-480l196 196q11 11 11 28t-11 28q-11 11-28 11t-28-11L480-424Z",
  add: "M440-440H240q-17 0-28.5-11.5T200-480q0-17 11.5-28.5T240-520h200v-200q0-17 11.5-28.5T480-760q17 0 28.5 11.5T520-720v200h200q17 0 28.5 11.5T760-480q0 17-11.5 28.5T720-440H520v200q0 17-11.5 28.5T480-200q-17 0-28.5-11.5T440-240v-200Z",
  play: "M320-273v-414q0-17 12-28.5t28-11.5q5 0 10.5 1.5T381-721l326 207q9 6 13.5 15t4.5 19q0 10-4.5 19T707-446L381-239q-5 3-10.5 4.5T360-233q-16 0-28-11.5T320-273Zm80-207Zm0 134 210-134-210-134v268Z",
  minus: "M240-440q-17 0-28.5-11.5T200-480q0-17 11.5-28.5T240-520h480q17 0 28.5 11.5T760-480q0 17-11.5 28.5T720-440H240Z",
  timer: "M400-840q-17 0-28.5-11.5T360-880q0-17 11.5-28.5T400-920h160q17 0 28.5 11.5T600-880q0 17-11.5 28.5T560-840H400Zm108.5 428.5Q520-423 520-440v-160q0-17-11.5-28.5T480-640q-17 0-28.5 11.5T440-600v160q0 17 11.5 28.5T480-400q17 0 28.5-11.5Zm-168 303Q275-137 226-186t-77.5-114.5Q120-366 120-440t28.5-139.5Q177-645 226-694t114.5-77.5Q406-800 480-800q62 0 119 20t107 58l28-28q11-11 28-11t28 11q11 11 11 28t-11 28l-28 28q38 50 58 107t20 119q0 74-28.5 139.5T734-186q-49 49-114.5 77.5T480-80q-74 0-139.5-28.5ZM678-242q82-82 82-198t-82-198q-82-82-198-82t-198 82q-82 82-82 198t82 198q82 82 198 82t198-82ZM480-440Z",
  back: "m313-440 196 196q12 12 11.5 28T508-188q-12 11-28 11.5T452-188L188-452q-6-6-8.5-13t-2.5-15q0-8 2.5-15t8.5-13l264-264q11-11 27.5-11t28.5 11q12 12 12 28.5T508-715L313-520h447q17 0 28.5 11.5T800-480q0 17-11.5 28.5T760-440H313Z",
  pencil: "M200-200h57l391-391-57-57-391 391v57Zm-40 80q-17 0-28.5-11.5T120-160v-97q0-16 6-30.5t17-25.5l505-504q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L313-143q-11 11-25.5 17t-30.5 6h-97Zm600-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z",
  tag: "M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h440q19 0 36 8.5t28 23.5l180 240q16 21 16 48t-16 48L664-192q-11 15-28 23.5t-36 8.5H160Zm0-80h440l180-240-180-240H160v480Zm310-240Z",
  arrowUp: "M440-647 244-451q-12 12-28 11.5T188-452q-11-12-11.5-28t11.5-28l264-264q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l264 264q11 11 11 27.5T772-452q-12 12-28.5 12T715-452L520-647v447q0 17-11.5 28.5T480-160q-17 0-28.5-11.5T440-200v-447Z",
  arrowDown: "M440-313v-447q0-17 11.5-28.5T480-800q17 0 28.5 11.5T520-760v447l196-196q12-12 28-11.5t28 12.5q11 12 11.5 28T772-452L508-188q-6 6-13 8.5t-15 2.5q-8 0-15-2.5t-13-8.5L188-452q-11-11-11-27.5t11-28.5q12-12 28.5-12t28.5 12l195 195Z",
  arrowRight: "M647-440H200q-17 0-28.5-11.5T160-480q0-17 11.5-28.5T200-520h447L451-716q-12-12-11.5-28t12.5-28q12-11 28-11.5t28 11.5l264 264q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L508-188q-11 11-27.5 11T452-188q-12-12-12-28.5t12-28.5l195-195Z",
  trash: "M280-120q-33 0-56.5-23.5T200-200v-520q-17 0-28.5-11.5T160-760q0-17 11.5-28.5T200-800h160q0-17 11.5-28.5T400-840h160q17 0 28.5 11.5T600-800h160q17 0 28.5 11.5T800-760q0 17-11.5 28.5T760-720v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM428.5-291.5Q440-303 440-320v-280q0-17-11.5-28.5T400-640q-17 0-28.5 11.5T360-600v280q0 17 11.5 28.5T400-280q17 0 28.5-11.5Zm160 0Q600-303 600-320v-280q0-17-11.5-28.5T560-640q-17 0-28.5 11.5T520-600v280q0 17 11.5 28.5T560-280q17 0 28.5-11.5ZM280-720v520-520Z",
  dumbbell: "m826-585-56-56 30-31-128-128-31 30-57-57 30-31q23-23 57-22.5t57 23.5l129 129q23 23 23 56.5T857-615l-31 30ZM346-104q-23 23-56.5 23T233-104L104-233q-23-23-23-56.5t23-56.5l30-30 57 57-31 30 129 129 30-31 57 57-30 30Zm397-336 57-57-303-303-57 57 303 303ZM463-160l57-58-302-302-58 57 303 303Zm-6-234 110-109-64-64-109 110 63 63Zm63 290q-23 23-57 23t-57-23L104-406q-23-23-23-57t23-57l57-57q23-23 56.5-23t56.5 23l63 63 110-110-63-62q-23-23-23-57t23-57l57-57q23-23 56.5-23t56.5 23l303 303q23 23 23 56.5T857-441l-57 57q-23 23-57 23t-57-23l-62-63-110 110 63 63q23 23 23 56.5T577-161l-57 57Z",
  chart: "M160-200h160v-320H160v320Zm240 0h160v-560H400v560Zm240 0h160v-240H640v240Zm-560 0v-320q0-33 23.5-56.5T160-600h160v-160q0-33 23.5-56.5T400-840h160q33 0 56.5 23.5T640-760v240h160q33 0 56.5 23.5T880-440v240q0 33-23.5 56.5T800-120H160q-33 0-56.5-23.5T80-200Z",
  grip: "M200-360q-17 0-28.5-11.5T160-400q0-17 11.5-28.5T200-440h560q17 0 28.5 11.5T800-400q0 17-11.5 28.5T760-360H200Zm0-160q-17 0-28.5-11.5T160-560q0-17 11.5-28.5T200-600h560q17 0 28.5 11.5T800-560q0 17-11.5 28.5T760-520H200Z",
  more: "M480-160q-33 0-56.5-23.5T400-240q0-33 23.5-56.5T480-320q33 0 56.5 23.5T560-240q0 33-23.5 56.5T480-160Zm0-240q-33 0-56.5-23.5T400-480q0-33 23.5-56.5T480-560q33 0 56.5 23.5T560-480q0 33-23.5 56.5T480-400Zm0-240q-33 0-56.5-23.5T400-720q0-33 23.5-56.5T480-800q33 0 56.5 23.5T560-720q0 33-23.5 56.5T480-640Z",
  upload: "M240-160q-33 0-56.5-23.5T160-240v-80q0-17 11.5-28.5T200-360q17 0 28.5 11.5T240-320v80h480v-80q0-17 11.5-28.5T760-360q17 0 28.5 11.5T800-320v80q0 33-23.5 56.5T720-160H240Zm200-486-75 75q-12 12-28.5 11.5T308-572q-11-12-11.5-28t11.5-28l144-144q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l144 144q12 12 11.5 28T652-572q-12 12-28.5 12.5T595-571l-75-75v286q0 17-11.5 28.5T480-320q-17 0-28.5-11.5T440-360v-286Z",
  info: "M508.5-291.5Q520-303 520-320v-160q0-17-11.5-28.5T480-520q-17 0-28.5 11.5T440-480v160q0 17 11.5 28.5T480-280q17 0 28.5-11.5Zm0-320Q520-623 520-640t-11.5-28.5Q497-680 480-680t-28.5 11.5Q440-657 440-640t11.5 28.5Q463-600 480-600t28.5-11.5ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z",
  sync: "M240-478q0 45 17 87.5t53 78.5l10 10v-58q0-17 11.5-28.5T360-400q17 0 28.5 11.5T400-360v160q0 17-11.5 28.5T360-160H200q-17 0-28.5-11.5T160-200q0-17 11.5-28.5T200-240h70l-16-14q-52-46-73-105t-21-119q0-94 48-170.5T337-766q14-8 29.5-1t20.5 23q5 15-.5 30T367-691q-58 32-92.5 88.5T240-478Zm480-4q0-45-17-87.5T650-648l-10-10v58q0 17-11.5 28.5T600-560q-17 0-28.5-11.5T560-600v-160q0-17 11.5-28.5T600-800h160q17 0 28.5 11.5T800-760q0 17-11.5 28.5T760-720h-70l16 14q49 49 71.5 106.5T800-482q0 94-48 170.5T623-194q-14 8-29.5 1T573-216q-5-15 .5-30t19.5-23q58-32 92.5-88.5T720-482Z",
  download: "M465-339.5q-7-2.5-13-8.5L308-492q-12-12-11.5-28t11.5-28q12-12 28.5-12.5T365-549l75 75v-286q0-17 11.5-28.5T480-800q17 0 28.5 11.5T520-760v286l75-75q12-12 28.5-11.5T652-548q11 12 11.5 28T652-492L508-348q-6 6-13 8.5t-15 2.5q-8 0-15-2.5ZM240-160q-33 0-56.5-23.5T160-240v-80q0-17 11.5-28.5T200-360q17 0 28.5 11.5T240-320v80h480v-80q0-17 11.5-28.5T760-360q17 0 28.5 11.5T800-320v80q0 33-23.5 56.5T720-160H240Z",
  dropdown: "M459-381 314-526q-3-3-4.5-6.5T308-540q0-8 5.5-14t14.5-6h304q9 0 14.5 6t5.5 14q0 2-6 14L501-381q-5 5-10 7t-11 2q-6 0-11-2t-10-7Z"
};

export function icon(name, label) {
  const meaning = label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" };
  return svg("svg", { class: "icon", viewBox: "0 -960 960 960", "data-icon": name, ...meaning }, svg("path", { d: ICONS[name] }));
}

export const iconButton = (name, label, onClick, props = {}) => el("button", { class: "icon-btn", type: "button", ariaLabel: label, onclick: onClick, ...props }, icon(name));

export const moreButton = (label, onOpen) => iconButton("more", label, onOpen, { ariaHasPopup: "menu", ariaExpanded: "false" });

export const glide = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

const PRESSABLE = ".icon-btn, .btn, .fab, .chip, .list-item.action, label.list-item, .menu-item, button.set-index, .check, .stepper button, .nav-item, .manage > .grow";
const TOUCH_SLOP = 8;

function ripple(host, x, y) {
  const layer = host.querySelector(":scope > .ripple") || host.appendChild(el("span", { class: "ripple" }));
  const box = layer.getBoundingClientRect();
  const radius = Math.hypot(box.width, box.height) / 2 + 10;
  const timing = (duration, easing = "linear") => ({ duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration, easing, fill: "forwards" });
  const wave = layer.appendChild(el("span", { style: { width: `${radius * 2}px`, height: `${radius * 2}px` } }));
  const grow = wave.animate({ scale: [(Math.max(box.width, box.height) * 0.3) / radius, 1] }, timing(225, "cubic-bezier(0.4, 0, 0.2, 1)"));
  const cx = Math.min(Math.max(x - box.left, 0), box.width);
  const cy = Math.min(Math.max(y - box.top, 0), box.height);
  wave.animate({ translate: [`${cx - radius}px ${cy - radius}px`, `${box.width / 2 - radius}px ${box.height / 2 - radius}px`] }, timing(225));
  const appear = wave.animate({ opacity: [0, 0.1] }, timing(75));
  return () => {
    appear.finish();
    grow.finished.then(() => wave.animate({ opacity: [0.1, 0] }, timing(150)).finished).catch(() => {}).finally(() => wave.remove());
  };
}

addEventListener("pointerdown", (event) => {
  const target = !event.button && event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
  if (!target || target.matches(":disabled")) return;
  const host = target.matches(".nav-item") ? (matchMedia("(width >= 1600px)").matches ? target : target.querySelector(".nav-indicator")) : target.matches(".manage > .grow") ? target.parentElement : target;
  const stop = new AbortController();
  let release = null;
  let timer = 0;
  const start = () => (release ??= ripple(host, event.clientX, event.clientY));
  const end = (pressed) => {
    stop.abort();
    clearTimeout(timer);
    if (pressed) start();
    release?.();
  };
  const own = (handler) => (other) => other.pointerId === event.pointerId && handler(other);
  addEventListener("pointerup", own(() => end(true)), { signal: stop.signal });
  addEventListener("pointercancel", own(() => end(false)), { signal: stop.signal });
  addEventListener("pointermove", own((other) => Math.hypot(other.clientX - event.clientX, other.clientY - event.clientY) > TOUCH_SLOP && end(false)), { signal: stop.signal });
  if (event.pointerType === "touch" && host.closest(".view, .sheet")) timer = setTimeout(start, 100);
  else start();
});

const FOCUSABLE = "button:not(:disabled), a[href]:not([role=tab]), input:not(:disabled), textarea";

const focusables = (node) => [...node.querySelectorAll(FOCUSABLE)];

export function keepFocus(scope, work) {
  const active = document.activeElement;
  const row = active?.closest("[data-key]") || null;
  const spot = active ? focusables(scope).indexOf(active) : -1;
  const inner = row ? focusables(row).indexOf(active) : -1;
  work();
  if (spot < 0 || (document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected)) return;
  const twin = row && scope.querySelector(`[data-key="${CSS.escape(row.dataset.key)}"]`);
  const items = focusables(twin || scope);
  items[Math.min(twin ? inner : spot, items.length - 1)]?.focus({ preventScroll: true });
}

let ids = 0;
const uid = () => `id-${++ids}`;

let liveRegion = null;

function announce(message) {
  const target = [...document.querySelectorAll("dialog:modal")].pop() || document;
  if (typeof target.ariaNotify === "function") return target.ariaNotify(message);
  const host = target === document ? document.body : target;
  if (!liveRegion || liveRegion.parentNode !== host) {
    liveRegion?.remove();
    liveRegion = el("div", { class: "sr-only", "aria-live": "polite", "aria-atomic": "true" });
    host.append(liveRegion);
  }
  liveRegion.textContent = "";
  requestAnimationFrame(() => {
    if (liveRegion) liveRegion.textContent = message;
  });
}

let tip = null;
let tipTimer = 0;

function hideTip() {
  clearTimeout(tipTimer);
  if (tip) tip.remove();
  tip = null;
}

function showTip(target) {
  hideTip();
  if (!target.isConnected) return;
  const node = el("div", {
    class: "tooltip",
    popover: "hint",
    ariaHidden: "true",
    text: target.ariaLabel,
    ontoggle: (event) => {
      if (event.newState === "closed") {
        node.remove();
        if (tip === node) tip = null;
      }
    }
  });
  tip = node;
  document.body.append(node);
  node.showPopover({ source: target });
}

function tipTarget(node) {
  const target = node instanceof Element ? node.closest(".icon-btn[aria-label], .fab[aria-label]") : null;
  if (!target || target.ariaExpanded === "true") return null;
  const label = target.querySelector(".fab-label");
  if (label && getComputedStyle(label).display !== "none") return null;
  return target;
}

export function startTooltips() {
  document.addEventListener("pointerover", (event) => {
    const target = event.pointerType === "mouse" ? tipTarget(event.target) : null;
    if (!target || target.contains(event.relatedTarget)) return;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => showTip(target), 500);
  });
  document.addEventListener("pointerout", (event) => {
    const target = event.target instanceof Element ? event.target.closest(".icon-btn, .fab") : null;
    if (target && !target.contains(event.relatedTarget)) hideTip();
  });
  document.addEventListener("focusin", (event) => {
    const target = event.target instanceof Element && event.target.matches(":focus-visible") ? tipTarget(event.target) : null;
    if (!target) return;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => {
      if (document.activeElement === target && target.matches(":focus-visible") && tipTarget(target)) showTip(target);
    }, 0);
  });
  document.addEventListener("focusout", hideTip);
  document.addEventListener("pointerdown", hideTip, true);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideTip();
  });
  addEventListener("scroll", hideTip, { capture: true, passive: true });
}

const ARROWS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

export function startArrowKeys() {
  document.addEventListener("keydown", (event) => {
    const step = ARROWS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof Element) || event.target.matches("input[type=text], textarea")) return;
    const group = event.target.closest(".list, .chips");
    if (!group) return;
    const items = [...group.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled)")].filter((node) => node.closest(".list, .chips") === group);
    const index = items.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length].focus();
  });
}

const rootMotion = (name) => {
  const [duration, easing] = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/ (.+)/s);
  return { duration: parseFloat(duration), easing };
};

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

const DISMISS_DISTANCE = 56;
const DISMISS_VELOCITY = 125;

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
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (event) => {
      if (event.target !== dialog) return false;
      const box = dialog.getBoundingClientRect();
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    };
    let backdrop = false;
    dialog.addEventListener("pointerdown", (event) => {
      backdrop = event.button === 0 && outside(event);
    });
    dialog.addEventListener("click", (event) => {
      if (backdrop && outside(event)) close();
      backdrop = false;
    });
  }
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

function menuItem(item, close) {
  return el("button", { class: "menu-item", type: "button", role: "menuitem", disabled: item.disabled, onclick: () => close(item.onSelect) }, [
    item.icon ? icon(item.icon) : null,
    el("span", { class: "menu-label" }, [el("span", { text: item.label }), item.detail ? el("span", { class: "menu-detail", text: item.detail }) : null])
  ]);
}

let openMenu = null;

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
