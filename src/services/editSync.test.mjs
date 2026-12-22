import assert from "node:assert/strict";
import test from "node:test";
import { applySnapshot, queueEdit, waitForSync } from "./editSync.js";

function setup() {
  const initial = {
    self: "a", owner: "a", epoch: 0, revision: 3, code: "", language: "javascript",
  };
  const room = { state: initial, ack: initial.revision };
  const sent = [];
  const send = (type, fields) => sent.push({ type, revision: room.state.revision, ...fields });
  const edit = (code, language = "javascript") => queueEdit(room, code, language, send);
  const snapshot = fields => applySnapshot(room, { ...initial, ...fields }, send);
  return { room, sent, edit, snapshot };
}

test("Run waits past 4.5 seconds for only the first and latest edits", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { room, sent, edit, snapshot } = setup();
  const code = 'console.log("hello")';
  for (let i = 1; i <= code.length; i++) edit(code.slice(0, i));
  const syncing = [];
  const run = waitForSync(room, room.state, value => syncing.push(value));
  snapshot({});
  assert.equal(sent.length, 1);
  t.mock.timers.tick(5000);
  await Promise.resolve();
  snapshot({ revision: 4, code: "c" });
  snapshot({ revision: 4, code: "c" });
  assert.deepEqual(sent, [
    { type: "edit", revision: 3, code: "c", language: "javascript" },
    { type: "edit", revision: 4, code, language: "javascript" },
  ]);
  assert.deepEqual(syncing, [true]);
  snapshot({ revision: 5, code });
  t.mock.timers.tick(25);
  await run;
  assert.deepEqual(syncing, [true, false]);
});

test("Run rejects a replaced draft even at the same optimistic revision", async () => {
  const { room, edit, snapshot } = setup();
  edit("a");
  edit("b");
  const run = waitForSync(room, room.state, () => {});
  edit("c", "python");
  snapshot({ revision: 4, code: "a" });
  snapshot({ revision: 5, code: "c", language: "python" });
  await assert.rejects(run, /still syncing/);
});

test("rejection or transfer discards the pending edit", () => {
  for (const change of [{ rejected: true }, { owner: "b", epoch: 1 }]) {
    const { room, sent, edit, snapshot } = setup();
    edit("a");
    edit("ab");
    snapshot({ revision: 4, code: "server", ...change });
    assert.equal(room.state.code, "server");
    assert.equal(sent.length, 1);
  }
});

test("sync times out after 20 seconds", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { room, edit } = setup();
  edit("a");
  const run = waitForSync(room, room.state, () => {});
  t.mock.timers.tick(20_000);
  await assert.rejects(run, /still syncing/);
});
