import test from "node:test";
import assert from "node:assert/strict";

globalThis.addEventListener = () => {};
const { scale } = await import("../public/app/chart.js");

test("a reps chart keeps whole-number ticks", () => {
  assert.deepEqual(scale([12, 12, 12], true).ticks, [11, 12, 13]);
  assert.deepEqual(scale([8, 15], true).ticks, [5, 10, 15, 20]);
});

test("a weight chart keeps steps of 2.5 kg", () => {
  assert.deepEqual(scale([60, 67]).ticks, [57.5, 60, 62.5, 65, 67.5]);
});
