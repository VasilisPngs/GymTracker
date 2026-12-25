import { el, svg } from "./dom.js";

function lifted(points, limit) {
  const levels = [...new Set(points.map((point) => point.value))].sort((a, b) => a - b);
  const room = Math.min(limit, ...levels.slice(1).map((value, index) => value - levels[index])) * 0.4;
  return points.map((point) => point.value + (point.lift || 0) * room);
}

export function sparkline(series) {
  const width = 100;
  const height = 40;
  const raw = series.map((point) => point.value);
  const values = lifted(series, Math.max(...raw) - Math.min(...raw) || Math.max(1, Math.max(...raw) * 0.1));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(1, max * 0.1);
  const step = width / (values.length - 1);
  const points = values.map((value, index) => [index * step, height - ((value - min) / span) * (height - 6) - 3]);
  const at = (index) => points[Math.min(points.length - 1, Math.max(0, index))];
  const clamp = (y) => Math.min(height - 3, Math.max(3, y));
  let line = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const [x0, y0] = at(index - 1);
    const [x1, y1] = at(index);
    const [x2, y2] = at(index + 1);
    const [x3, y3] = at(index + 2);
    line += ` C${(x1 + (x2 - x0) / 6).toFixed(2)} ${clamp(y1 + (y2 - y0) / 6).toFixed(2)} ${(x2 - (x3 - x1) / 6).toFixed(2)} ${clamp(y2 - (y3 - y1) / 6).toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  return svg("svg", { class: "spark", viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", "aria-hidden": "true" }, [
    svg("path", { class: "area", d: `${line} L${width} ${height} L0 ${height} Z` }),
    svg("path", { d: line, "vector-effect": "non-scaling-stroke" })
  ]);
}

function scale(values, whole) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const raw = (max - min || Math.max(1, max * 0.1)) / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= raw && (!whole || Number.isInteger(value)));
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  if (low >= min) low -= step;
  if (high <= max) high += step;
  low = Math.max(0, low);
  const ticks = [];
  for (let value = low; value <= high + step / 2; value += step) ticks.push(Math.round(value * 100) / 100);
  return { low, high, ticks };
}

export function progressChart(points, { format, axis, onSelect, whole }) {
  const raw = points.map((point) => point.value);
  const { low, high, ticks } = scale(raw, whole);
  const values = lifted(points, Math.min(ticks[1] - ticks[0], high - Math.max(...raw)));
  const first = points[0].at;
  const span = points[points.length - 1].at - first;
  const xs = points.map((point) => (span ? (point.at - first) / span : 0.5));
  const ys = values.map((value) => 1 - (value - low) / (high - low));
  const coords = xs.map((x, index) => `${(x * 100).toFixed(3)} ${(ys[index] * 100).toFixed(3)}`);
  const line = `M${coords.join(" L")}`;
  const area = points.length > 1 ? svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none" }, svg("path", { class: "area", d: `${line} L${(xs[xs.length - 1] * 100).toFixed(3)} 100 L${(xs[0] * 100).toFixed(3)} 100 Z` })) : null;
  const stroke = points.length > 1 ? svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none" }, svg("path", { class: "line", d: line, "vector-effect": "non-scaling-stroke" })) : null;
  const dots = points.map((_, index) => el("span", { class: "chart-dot", style: { left: `${xs[index] * 100}%`, top: `${ys[index] * 100}%` } }));
  const rule = el("span", { class: "chart-rule" });
  const plot = el("div", { class: "chart-plot" }, [
    area,
    ...ticks.map((value) => el("span", { class: "chart-tick", style: { top: `${(1 - (value - low) / (high - low)) * 100}%` } }, el("span", { class: "num", text: format(value) }))),
    stroke,
    rule,
    ...dots
  ]);
  const labels = points.length > 1 ? [axis(first), axis(points[points.length - 1].at)] : [axis(first)];
  const chart = el("div", { class: points.length > 24 ? "chart dense" : "chart", ariaHidden: "true" }, [plot, el("div", { class: points.length > 1 ? "chart-axis" : "chart-axis single" }, labels.map((text) => el("span", { text })))]);
  let selected = -1;
  const select = (index) => {
    if (index === selected) return;
    if (selected >= 0) dots[selected].classList.remove("on");
    selected = index;
    if (index >= 0) {
      dots[index].classList.add("on");
      rule.style.left = `${xs[index] * 100}%`;
    }
    rule.classList.toggle("on", index >= 0);
    onSelect(index >= 0 ? index : null);
  };
  const pick = (event) => {
    const box = plot.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    let nearest = 0;
    xs.forEach((value, index) => {
      if (Math.abs(value - x) < Math.abs(xs[nearest] - x)) nearest = index;
    });
    select(nearest);
  };
  chart.addEventListener("pointerdown", pick);
  chart.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || event.buttons) pick(event);
  });
  chart.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "mouse") select(-1);
  });
  chart.addEventListener("pointercancel", () => select(-1));
  chart.addEventListener("pointerleave", () => select(-1));
  return chart;
}
