import { svg } from "./dom.js";

export function sparkline(values) {
  const width = 100;
  const height = 40;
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
