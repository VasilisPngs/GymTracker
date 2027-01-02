import { glide } from "./dom.js";

function installed() {
  return navigator.standalone === true;
}

function screenHeight() {
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  if (innerWidth < short) return innerHeight;
  const landscape = screen.orientation?.type ? screen.orientation.type.startsWith("landscape") : innerWidth > innerHeight;
  return landscape ? short : long;
}

let viewport = "";

function syncViewport() {
  const host = document.getElementById("dialog-host");
  const view = visualViewport;
  const cover = Math.max(innerHeight, installed() ? screenHeight() : 0);
  const lift = Math.max(0, Math.round(cover - view.offsetTop - view.height));
  const next = `${cover}|${lift}`;
  if (next === viewport) return;
  viewport = next;
  host.style.setProperty("--keyboard", `${lift}px`);
}

let barFrame = 0;
let barDirty = true;
const topbar = document.querySelector(".topbar");
const barTitle = document.getElementById("bar-title");
const barSubtitle = document.getElementById("bar-subtitle");
const view = document.getElementById("view");

function paintBars() {
  barFrame = 0;
  const root = document.documentElement;
  if (root.classList.contains("locked")) return;
  const scrolled = scrollY > 0;
  const listBar = view.querySelector(".list-bar");
  const stuck = Boolean(listBar && scrolled && listBar.getBoundingClientRect().top <= topbar.getBoundingClientRect().bottom + 0.5);
  root.classList.toggle("scrolled", scrolled);
  if (listBar) listBar.classList.toggle("stuck", stuck);
  if (!barDirty) return;
  barDirty = false;
  const title = view.dataset.title || "";
  if (barTitle.textContent !== title) barTitle.textContent = title;
  const subtitle = view.dataset.subtitle || "";
  if (barSubtitle.textContent !== subtitle) barSubtitle.textContent = subtitle;
  const hasPageHead = Boolean(view.querySelector(":scope > .page-head"));
  if (hasPageHead) {
    barTitle.setAttribute("aria-hidden", "true");
    barSubtitle.setAttribute("aria-hidden", "true");
    barTitle.removeAttribute("role");
    barTitle.removeAttribute("aria-level");
  } else {
    barTitle.removeAttribute("aria-hidden");
    barSubtitle.removeAttribute("aria-hidden");
    if (title) {
      barTitle.setAttribute("role", "heading");
      barTitle.setAttribute("aria-level", "1");
    } else {
      barTitle.removeAttribute("role");
      barTitle.removeAttribute("aria-level");
    }
  }
}

function scheduleBars() {
  if (!barFrame) barFrame = requestAnimationFrame(paintBars);
}

export function watchBars() {
  barDirty = true;
  scheduleBars();
}

export function scrollViewTop() {
  scrollTo({ top: 0, behavior: "instant" });
}

const TYPING = 'input[type="text"], textarea';
let dragStart = null;
let typingTop = null;
let restoreToken = 0;
let restoreAc = null;

function trackDrag(event) {
  restoreToken += 1;
  restoreAc?.abort();
  restoreAc = null;
  const field = document.activeElement;
  const typing = event.touches.length === 1 && field && field.matches(TYPING) && !field.closest("dialog") && event.target !== field;
  dragStart = typing ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
}

function dismissOnDrag(event) {
  if (!dragStart) return;
  const dx = Math.abs(event.touches[0].clientX - dragStart.x);
  const dy = Math.abs(event.touches[0].clientY - dragStart.y);
  if (Math.max(dx, dy) < 10) return;
  if (dy > dx) document.activeElement?.blur();
  dragStart = null;
}

function rememberTop(event) {
  if (typingTop !== null || !(event.target instanceof Element) || !event.target.matches(TYPING) || event.target.closest("dialog") || !matchMedia("(pointer: coarse)").matches) return;
  typingTop = { top: scrollY, path: location.pathname };
}

function restoreTop(event) {
  const next = event.relatedTarget;
  if (typingTop === null || (next instanceof Element && next.matches(TYPING))) return;
  const { top, path } = typingTop;
  typingTop = null;
  const token = ++restoreToken;
  restoreAc?.abort();
  const ac = (restoreAc = new AbortController());
  const settle = () => {
    if (token !== restoreToken) return;
    ac.abort();
    if (restoreAc === ac) restoreAc = null;
    if (location.pathname === path && scrollY > top + 1) {
      restoreToken += 1;
      scrollTo({ top, behavior: glide() });
    }
  };
  visualViewport.addEventListener("resize", () => requestAnimationFrame(settle), { once: true, signal: ac.signal });
  setTimeout(settle, 700);
}

export function startShell() {
  addEventListener("scroll", scheduleBars, { passive: true });
  addEventListener("pageunlocked", scheduleBars);
  addEventListener("touchstart", trackDrag, { passive: true });
  addEventListener("touchmove", dismissOnDrag, { passive: true });
  requestAnimationFrame(() => setTimeout(syncViewport));
  visualViewport.addEventListener("resize", syncViewport);
  visualViewport.addEventListener("scroll", syncViewport);
  addEventListener("focusin", rememberTop);
  addEventListener("focusout", restoreTop);
}
