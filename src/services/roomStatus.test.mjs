import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyRoom, roomLoadingMessage } from "./roomStatus.js";

const c = (roomId, roomName, serverRoom) =>
  classifyRoom({ roomId, roomName, serverRoom });

test("empty id stays idle", () => {
  assert.equal(c("", "Sprint", { exists: false, name: "" }), "idle");
});

test("checking (serverRoom null) with name offers create", () => {
  // Ack never arrived (flaky mobile link): assume new room, don't dead-end on
  // a disabled "Join room". A confirmed nameMismatch is the only real block.
  assert.equal(c("abc", "Sprint", null), "create");
});

test("checking (serverRoom null) without name stays idle", () => {
  assert.equal(c("abc", "  ", null), "idle");
});

test("unknown id with name offers create", () => {
  assert.equal(c("abc", "Sprint", { exists: false, name: "" }), "create");
});

test("unknown id without name stays idle", () => {
  assert.equal(c("abc", "  ", { exists: false, name: "" }), "idle");
});

test("existing id with matching name offers join", () => {
  assert.equal(c("abc", " Sprint ", { exists: true, name: "Sprint" }), "join");
});

test("existing id with wrong name flags mismatch", () => {
  assert.equal(c("abc", "Other", { exists: true, name: "Sprint" }), "nameMismatch");
});

test("existing room with empty stored name allows join", () => {
  assert.equal(c("abc", "Sprint", { exists: true, name: "" }), "join");
});

test("a failed room lookup is distinct from an available room ID", () => {
  assert.equal(classifyRoom({
    roomId: "room", roomName: "Test", serverRoom: { error: "Unavailable" },
  }), "unavailable");
});

test("loading status distinguishes creating from joining", () => {
  assert.equal(roomLoadingMessage(true), "Creating a room…");
  assert.equal(roomLoadingMessage(false), "Connecting to room…");
});
