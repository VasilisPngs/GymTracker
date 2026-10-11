import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";

globalThis.location = { reload() {} };

function seed(version, stores) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gymtracker", version);
    request.onupgradeneeded = () => {
      const connection = request.result;
      for (const [name, keyPath] of Object.entries(stores)) connection.createObjectStore(name, { keyPath });
    };
    request.onsuccess = () => {
      const connection = request.result;
      const tx = connection.transaction(Object.keys(stores), "readwrite");
      tx.objectStore("exercises").put({ id: "old-exercise", name: "Chest press", rev: 9 });
      tx.objectStore("outbox").put({ table: "exercises", id: "old-exercise", row: { id: "old-exercise" } });
      tx.objectStore("meta").put({ key: "cursors", value: { exercises: "9:old-exercise" } });
      tx.oncomplete = () => {
        connection.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

function drop() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("gymtracker");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

test("the database left by the first GymTracker on this address is cleared instead of refusing to open", async () => {
  await drop();
  await seed(6, { exercises: "id", exercise_sets: "id", outbox: ["table", "id"], meta: "key" });
  const db = await import("../public/app/db.js?legacy");
  assert.deepEqual(await db.readAll("exercises"), []);
  assert.deepEqual(await db.readAll("workouts"), []);
  assert.equal(await db.countOutbox(), 0);
  assert.equal(await db.getMeta("cursors", null), null);
});

test("a database from the first GymTracker with other stores at version 3 is cleared too", async () => {
  await drop();
  await seed(3, { sessions: "id", exercises: "id", outbox: ["table", "id"], meta: "key" });
  const db = await import("../public/app/db.js?legacy3");
  assert.deepEqual(await db.readAll("exercises"), []);
  assert.equal(await db.countOutbox(), 0);
});

for (const version of [3, 7]) {
  test(`a database with today's stores at version ${version} keeps its rows and the changes still waiting to be pushed`, async () => {
    await drop();
    const stores = { outbox: ["table", "id"], meta: "key" };
    for (const table of ["exercises", "exercise_sets", "prefs", "programs", "program_exercises", "workouts", "workout_exercises", "workout_sets"]) stores[table] = "id";
    await seed(version, stores);
    const db = await import(`../public/app/db.js?current${version}`);
    assert.equal((await db.readAll("exercises")).length, 1);
    assert.equal(await db.countOutbox(), 1);
    assert.deepEqual(await db.getMeta("cursors", null), { exercises: "9:old-exercise" });
  });
}
