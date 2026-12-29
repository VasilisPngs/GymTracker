import { el, svg } from "./dom.js";

let gradients = 0;

function gradient(id) {
  return svg("defs", {}, svg("linearGradient", { id, x1: "0", y1: "0", x2: "0", y2: "1" }, [
    svg("stop", { offset: "0%", class: "chart-grad-top" }),
    svg("stop", { offset: "100%", class: "chart-grad-bottom" })
  ]));
}

function monotonePath(points) {
  const format = (n) => n.toFixed(2);
  let path = `M${format(points[0][0])} ${format(points[0][1])}`;
  if (points.length === 2) return `${path} L${format(points[1][0])} ${format(points[1][1])}`;
  const count = points.length;
  const dx = [];
  const slope = [];
  for (let i = 0; i < count - 1; i += 1) {
    const step = points[i + 1][0] - points[i][0];
    dx.push(step);
    slope.push(step > 0 ? (points[i + 1][1] - points[i][1]) / step : 0);
  }
  const tangent = new Array(count).fill(0);
  tangent[0] = slope[0];
  tangent[count - 1] = slope[count - 2];
  for (let i = 1; i < count - 1; i += 1) {
    if (slope[i - 1] * slope[i] <= 0) continue;
    const w1 = dx[i - 1] + 2 * dx[i];
    const w2 = 2 * dx[i - 1] + dx[i];
    tangent[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
  }
  for (let i = 0; i < count - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const norm = Math.hypot(a, b);
    if (norm > 3) {
      const ratio = 3 / norm;
      tangent[i] = ratio * a * slope[i];
      tangent[i + 1] = ratio * b * slope[i];
    }
  }
  for (let i = 0; i < count - 1; i += 1) {
    const step = dx[i] / 3;
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    path += ` C${format(x1 + step)} ${format(y1 + tangent[i] * step)} ${format(x2 - step)} ${format(y2 - tangent[i + 1] * step)} ${format(x2)} ${format(y2)}`;
  }
  return path;
}

function lifted(points, limit) {
  const levels = [...new Set(points.map((point) => point.value))].sort((a, b) => a - b);
  const room = Math.min(limit, ...levels.slice(1).map((value, index) => value - levels[index])) * 0.4;
  return points.map((point) => point.value + (point.lift || 0) * room);
}

export function sparkline(series) {
  const width = 72;
  const height = 32;
  const padX = 4;
  const padY = 5;
  const raw = series.map((point) => point.value);
  const values = lifted(series, Math.max(...raw) - Math.min(...raw) || Math.max(1, Math.max(...raw) * 0.1));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(1, max * 0.1);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const step = innerW / (values.length - 1);
  const points = values.map((value, index) => [padX + index * step, height - padY - ((value - min) / span) * innerH]);
  const line = monotonePath(points);
  const [firstX] = points[0];
  const [lastX, lastY] = points[points.length - 1];
  const id = `chart-grad-${++gradients}`;
  return svg("svg", { class: "spark", viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" }, [
    gradient(id),
    svg("path", { class: "area", d: `${line} L${lastX.toFixed(2)} ${height} L${firstX.toFixed(2)} ${height} Z`, fill: `url(#${id})` }),
    svg("path", { class: "line", d: line }),
    svg("circle", { class: "spark-end", cx: lastX.toFixed(2), cy: lastY.toFixed(2), r: "2.75" })
  ]);
}

function scale(values, whole) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const raw = (max - min || Math.max(1, max * 0.1)) / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= raw && (!whole || Number.isInteger(value))) || (whole ? 1 : raw);
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  if (low >= min) low -= step;
  if (high <= max) high += step;
  low = Math.max(0, low);
  const ticks = [];
  for (let value = low; value <= high + step / 2; value += step) ticks.push(Math.round(value * 100) / 100);
  return { low, high, ticks };
}

export function progressChart(points, { format, axis, label, describe, onSelect, whole }) {
  const raw = points.map((point) => point.value);
  const { low, high, ticks } = scale(raw, whole);
  const values = lifted(points, Math.min(ticks[1] - ticks[0], high - Math.max(...raw)));
  const first = points[0].at;
  const span = points[points.length - 1].at - first;
  const xs = points.map((point) => (span ? (point.at - first) / span : 0.5));
  const ys = values.map((value) => 1 - (value - low) / (high - low));
  const coords = xs.map((x, index) => [x * 100, ys[index] * 100]);
  const line = points.length > 1 ? monotonePath(coords) : "";
  const id = `chart-grad-${++gradients}`;
  const area =
    points.length > 1
      ? svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }, [
          gradient(id),
          svg("path", { class: "area", d: `${line} L${(xs[xs.length - 1] * 100).toFixed(2)} 100 L${(xs[0] * 100).toFixed(2)} 100 Z`, fill: `url(#${id})` })
        ])
      : null;
  const stroke =
    points.length > 1
      ? svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }, svg("path", { class: "line", d: line, "vector-effect": "non-scaling-stroke" }))
      : null;
  const dots = points.map((_, index) => el("span", { class: "chart-dot", style: { left: `${xs[index] * 100}%`, top: `${ys[index] * 100}%` } }));
  const rule = el("span", { class: "chart-rule" });
  const plot = el("div", { class: "chart-plot", ariaHidden: "true" }, [
    area,
    ...ticks.map((value, index) =>
      el("span", { class: index === 0 ? "chart-tick base" : "chart-tick", style: { top: `${(1 - (value - low) / (high - low)) * 100}%` } }, el("span", { class: "num", text: format(value) }))
    ),
    stroke,
    rule,
    ...dots
  ]);
  const labels = points.length > 1 ? [axis(first), axis(points[points.length - 1].at)] : [axis(first)];
  const last = points.length - 1;
  const chart = el(
    "div",
    {
      class: points.length > 24 ? "chart dense" : "chart",
      tabIndex: 0,
      role: "slider",
      ariaLabel: label,
      ariaOrientation: "horizontal",
      ariaValueMin: "1",
      ariaValueMax: String(points.length),
      ariaValueNow: String(points.length),
      ariaValueText: describe(last)
    },
    [plot, el("div", { class: points.length > 1 ? "chart-axis" : "chart-axis single", ariaHidden: "true" }, labels.map((text) => el("span", { text })))]
  );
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
    const active = index >= 0 ? index : last;
    chart.ariaValueNow = String(active + 1);
    chart.ariaValueText = describe(active);
    onSelect(index >= 0 ? index : null);
  };
  const pick = (event) => {
    const box = plot.getBoundingClientRect();
    if (box.width <= 0) return;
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
  chart.addEventListener("pointerleave", () => {
    if (document.activeElement !== chart) select(-1);
  });
  chart.addEventListener("focus", () => {
    if (chart.matches(":focus-visible") && selected < 0) select(last);
  });
  chart.addEventListener("blur", () => select(-1));
  chart.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      select(selected < 0 ? Math.max(0, last - 1) : Math.max(0, selected - 1));
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      select(selected < 0 ? last : Math.min(last, selected + 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      select(0);
    } else if (event.key === "End") {
      event.preventDefault();
      select(last);
    } else if (event.key === "Escape" && selected >= 0) {
      event.preventDefault();
      select(-1);
    }
  });
  return chart;
}
