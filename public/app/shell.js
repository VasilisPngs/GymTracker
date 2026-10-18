function installed() {
  return navigator.standalone === true;
}

function screenHeight() {
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  return innerHeight >= innerWidth ? long : short;
}

function syncShell() {
  const root = document.documentElement;
  if (installed()) root.style.setProperty("--shell-min", `${Math.max(screenHeight(), innerHeight) + 1}px`);
  else root.style.removeProperty("--shell-min");
}

let viewport = "";

function syncViewport() {
  const host = document.getElementById("dialog-host");
  const view = visualViewport;
  const cover = Math.max(innerHeight, matchMedia("(pointer: coarse)").matches ? screenHeight() : 0);
  const lift = Math.max(0, Math.round(cover - view.offsetTop - view.height));
  const next = `${cover}|${lift}`;
  if (next === viewport) return;
  viewport = next;
  host.style.setProperty("--keyboard", `${lift}px`);
}

let barFrame = 0;
const barTitle = document.getElementById("bar-title");
const barSubtitle = document.getElementById("bar-subtitle");
const view = document.getElementById("view");

function paintBars() {
  barFrame = 0;
  const root = document.documentElement;
  if (root.classList.contains("locked")) return;
  root.classList.toggle("scrolled", scrollY > 0);
  const listBar = view.querySelector(".list-bar");
  if (listBar) listBar.classList.toggle("stuck", scrollY > 0 && listBar.getBoundingClientRect().top <= parseFloat(getComputedStyle(listBar).top) + 0.5);
  const title = view.dataset.title || "";
  if (barTitle.textContent !== title) barTitle.textContent = title;
  const clock = view.dataset.clock || "";
  const subtitle = clock || view.dataset.subtitle || "";
  if (barSubtitle.textContent !== subtitle) barSubtitle.textContent = subtitle;
  barSubtitle.classList.toggle("clock", Boolean(clock));
}

export function watchBars() {
  if (!barFrame) barFrame = requestAnimationFrame(paintBars);
}

export function scrollViewTop() {
  scrollTo({ top: 0, behavior: "instant" });
}

const TYPING = 'input[type="text"], textarea';
let dragStart = null;
let typingTop = null;
let restoreToken = 0;

function trackDrag(event) {
  restoreToken += 1;
  const field = document.activeElement;
  const typing = event.touches.length === 1 && field && field.matches(TYPING) && !field.closest("dialog") && event.target !== field;
  dragStart = typing ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
}

function dismissOnDrag(event) {
  if (!dragStart) return;
  const dx = Math.abs(event.touches[0].clientX - dragStart.x);
  const dy = Math.abs(event.touches[0].clientY - dragStart.y);
  if (Math.max(dx, dy) < 10) return;
  if (dy > dx) document.activeElement.blur();
  dragStart = null;
}

function rememberTop(event) {
  if (typingTop !== null || !event.target.matches(TYPING) || event.target.closest("dialog") || !matchMedia("(pointer: coarse)").matches) return;
  typingTop = { top: scrollY, path: location.pathname };
}

function restoreTop(event) {
  const next = event.relatedTarget;
  if (typingTop === null || (next instanceof Element && next.matches(TYPING))) return;
  const { top, path } = typingTop;
  typingTop = null;
  const token = ++restoreToken;
  const settle = () => {
    if (token !== restoreToken) return;
    if (location.pathname === path && scrollY > top + 1) {
      restoreToken += 1;
      scrollTo({ top, behavior: "smooth" });
    }
  };
  visualViewport.addEventListener("resize", () => requestAnimationFrame(settle), { once: true });
  setTimeout(settle, 700);
}

export function startShell() {
  for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
    addEventListener(name, (event) => event.preventDefault(), { passive: false });
  }
  syncShell();
  addEventListener("resize", syncShell);
  addEventListener("pageshow", syncShell);
  addEventListener("scroll", watchBars, { passive: true });
  addEventListener("touchstart", trackDrag, { passive: true });
  addEventListener("touchmove", dismissOnDrag, { passive: true });
  syncViewport();
  visualViewport.addEventListener("resize", syncViewport);
  visualViewport.addEventListener("scroll", syncViewport);
  addEventListener("focusin", rememberTop);
  addEventListener("focusout", restoreTop);
}
