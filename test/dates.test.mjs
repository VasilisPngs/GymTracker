import test from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Athens";

const { dayStart, daysBetween } = await import("../public/app/i18n.js");

test("day boundaries follow the calendar across the October clock change", () => {
  const noon = new Date(2026, 9, 25, 12).getTime();
  assert.equal(new Date(noon).getTimezoneOffset(), -120);
  assert.equal(dayStart(noon, 1), new Date(2026, 9, 26).getTime());
  assert.equal(dayStart(noon, 1) - dayStart(noon), 25 * 3600000);
  assert.equal(dayStart(noon, -7), new Date(2026, 9, 18).getTime());
  assert.equal(daysBetween(new Date(2026, 9, 25, 23, 30).getTime(), new Date(2026, 9, 26, 0, 30).getTime()), 1);
  assert.equal(daysBetween(new Date(2026, 2, 28, 23).getTime(), new Date(2026, 2, 30, 1).getTime()), 2);
});
