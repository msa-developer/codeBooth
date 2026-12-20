import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createRooms } from "./rooms.js";

class Peer extends EventEmitter {
  readyState = 1;
  send(data) {
    this.last = JSON.parse(data);
  }
  close() {
    this.emit("close");
  }
  act(data) {
    this.emit("message", JSON.stringify(data));
  }
}
const input = { roomId: "shared", username: "Same name", roomName: "Test" };
function add(hub, params = input) {
  const p = hub.join(params);
  hub.connect(p, new Peer());
  return p;
}
test("one winner per epoch, authoritative edits and execution, room isolation", async () => {
  const hub = createRooms();
  const a = add(hub),
    b = add(hub),
    c = add(hub, { ...input, roomId: "separate" });
  const edit = {
    type: "edit",
    epoch: 0,
    revision: 0,
    language: "python",
    code: "print(42)",
  };
  b.ws.act(edit);
  assert.ok(b.ws.last.rejected);
  a.ws.act(edit);
  a.ws.act({ ...edit, code: "stale" });
  assert.ok(a.ws.last.rejected);
  const d = add(hub);
  assert.equal(d.ws.last.code, edit.code);
  b.ws.act({ type: "take", epoch: 0 });
  d.ws.act({ type: "take", epoch: 0 });
  a.ws.act({ ...edit, revision: 1, code: "late" });
  assert.equal(a.ws.last.owner, b.id);
  assert.equal(c.ws.last.code, "");
  await hub.run(d, async ({ code }) => {
    assert.equal(code, edit.code);
    return "42";
  });
  assert.equal(a.ws.last.output, "42");
  assert.equal(b.ws.last.output, "42");
  hub.leave(b);
  assert.equal(d.ws.last.owner, a.id);
  for (const p of [a, c, d]) hub.leave(p);
});
test("unexpected disconnect can resume, explicit exit wipes and abandoned rooms expire", async () => {
  const deleted = [];
  const hub = createRooms({ expireMs: 30, close: (r) => deleted.push(r.id) });
  const p = add(hub);
  p.ws.close();
  const rejoined = add(hub, { ...input, token: p.token });
  assert.equal(rejoined.id, p.id);
  hub.leave(p);
  assert.equal(hub.sessions.size, 0);
  assert.deepEqual(deleted, [p.room.id]);
  const fresh = add(hub);
  assert.notEqual(fresh.room.id, p.room.id);
  fresh.ws.close();
  await delay(60);
  assert.equal(hub.rooms.size, 0);
  assert.equal(deleted.length, 2);
});
test("presentation lock is independent of edit ownership and releases on disconnect", () => {
  const hub = createRooms();
  const a = add(hub),
    b = add(hub);
  b.ws.act({ type: "share" });
  a.ws.act({ type: "share" });
  assert.equal(a.ws.last.presenter, b.id);
  assert.equal(a.ws.last.owner, a.id);
  b.ws.close();
  assert.equal(a.ws.last.presenter, null);
  a.ws.act({ type: "share" });
  assert.equal(a.ws.last.presenter, a.id);
  hub.leave(a);
  hub.leave(b);
});
