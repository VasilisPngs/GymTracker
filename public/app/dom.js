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

export function append(node, children) {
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
export const TOUCH_SLOP = 8;
export const DISMISS_DISTANCE = 56;
export const DISMISS_VELOCITY = 125;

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
export const uid = () => `id-${++ids}`;

export const announce = (message) => ([...document.querySelectorAll("dialog:modal")].pop() || document).ariaNotify(message);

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
    if (event.key === "Escape") clearTimeout(tipTimer);
  });
  addEventListener("scroll", hideTip, { capture: true, passive: true });
}

const ARROWS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

export function startArrowKeys() {
  document.addEventListener("keydown", (event) => {
    const step = ARROWS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof Element) || event.target.matches("input[type=text], input[type=search], textarea")) return;
    const group = event.target.closest(".list, .chips");
    if (!group) return;
    const items = [...group.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled)")].filter((node) => node.closest(".list, .chips") === group);
    const index = items.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length].focus();
  });
}

export const rootMotion = (name) => {
  const [duration, easing] = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/ (.+)/s);
  return { duration: parseFloat(duration), easing };
};
