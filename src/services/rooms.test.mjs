import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, after } from "node:test";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db.server.js";
import { rooms, roomMembers, syncCleanup } from "./schema.js";
import { release } from "./resources.js";
import {
  applyMessage, publishView, connectMember, disconnectMember, joinRoom, leaveRoom, roomSnapshot,
  renewMember, roomStatus, runRoom, sweepRooms, withMember,
} from "./activeRooms.js";

const database = process.env.TEST_DATABASE_URL;
if (database) {
  process.env.DATABASE_URL = database;
  after(() => getDb().$client.end());
}
const integration = (name, fn) =>
  test(name, { skip: !database && "Set TEST_DATABASE_URL to a migrated test database" }, fn);

const room = () => ({ roomId: randomUUID(), roomName: "Test", username: "Same name" });
async function attach(token) {
  const connectionId = randomUUID();
  return { token, connectionId, ...await connectMember(token, connectionId) };
}
async function join(input) {
  const { token, created } = await joinRoom(input);
  assert.ok(token);
  return { ...await attach(token), created };
}

integration("room members share authoritative edits, ownership, execution and cursor updates", async (t) => {
  const input = room();
  const first = await join(input);
  t.after(() => leaveRoom(first.token));
  const second = await join(input);
  t.after(() => leaveRoom(second.token));
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  const third = await join(input);
  t.after(() => leaveRoom(third.token));
  const separate = await join(room());
  t.after(() => leaveRoom(separate.token));
  assert.deepEqual(await roomStatus(input.roomId), { exists: true, name: input.roomName });
  assert.equal((await joinRoom({ ...input, roomName: "Other" })).status, 409);

  const edit = { type: "edit", epoch: 0, revision: 0, code: "print(42)", language: "python" };
  assert.equal(await applyMessage(second.token, second.connectionId, edit), false);
  const edits = await Promise.all([
    applyMessage(first.token, first.connectionId, edit),
    applyMessage(first.token, first.connectionId, { ...edit, code: "print(21)" }),
  ]);
  assert.equal(edits.filter(Boolean).length, 1);
  const code = (await roomSnapshot(second)).code;
  assert.equal(code, edits[0] ? edit.code : "print(21)");
  assert.equal((await roomSnapshot(separate)).code, "");

  const take = { type: "take", epoch: 0 };
  const results = await Promise.all([
    applyMessage(second.token, second.connectionId, take),
    applyMessage(third.token, third.connectionId, take),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  const owner = results[0] ? second : third;
  assert.equal((await roomSnapshot(first)).owner, owner.memberId);
  assert.equal(await applyMessage(first.token, first.connectionId, { ...edit, revision: 1 }), false);

  assert.deepEqual(await runRoom({ token: first.token, epoch: 1, revision: 1 }, async (request) => {
    assert.equal(request.code, code);
    return "42";
  }), { output: "42", version: (await roomSnapshot(second)).version });
  assert.equal((await roomSnapshot(second)).output, "42");

  const listener = await getDb().$client.connect();
  const views = [];
  const receive = ({ payload }) => {
    const event = JSON.parse(payload);
    if (event.view && event.roomId === owner.roomId) views.push(event.view);
  };
  listener.on("notification", receive);
  try {
    await listener.query("LISTEN codebooth_room");
    const view = { epoch: 1, anchor: [1, 1], cursor: [1, 3], top: [1, 1] };
    const before = await roomSnapshot(second);
    await publishView(first.token, first.connectionId, view);
    await publishView(owner.token, owner.connectionId, { ...view, epoch: 0 });
    await publishView(owner.token, owner.connectionId, { ...view, cursor: [-1, 0] });
    await publishView(owner.token, owner.connectionId, view);
    await listener.query("SELECT 1");
    assert.deepEqual(views, [view]);
    assert.equal((await roomSnapshot(second)).version, before.version);
  } finally {
    await listener.query("UNLISTEN codebooth_room");
    listener.off("notification", receive);
    listener.release();
  }
  await disconnectMember(first.token, first.connectionId);
  assert.equal((await roomSnapshot(second)).owner, owner.memberId);
});

integration("reconnect, final leave, and expiry isolate recreated rooms from old sessions", async (t) => {
  const input = room();
  const first = await join(input);
  t.after(() => leaveRoom(first.token));
  await applyMessage(first.token, first.connectionId, {
    type: "edit", epoch: 0, revision: 0, code: "saved", language: "javascript",
  });
  await disconnectMember(first.token, first.connectionId);
  assert.deepEqual(await joinRoom({ ...input, token: first.token }), { token: first.token, created: false });
  const reconnected = await attach(first.token);
  assert.equal(reconnected.memberId, first.memberId);
  assert.equal((await roomSnapshot(reconnected)).code, "saved");
  await disconnectMember(first.token, first.connectionId);
  assert.equal((await roomSnapshot(reconnected)).code, "saved");

  await leaveRoom(first.token);
  assert.deepEqual(await getDb().select().from(rooms).where(eq(rooms.id, first.roomId)), []);
  assert.deepEqual(await getDb().select().from(roomMembers)
    .where(eq(roomMembers.roomId, first.roomId)), []);
  assert.equal((await roomStatus(input.roomId)).exists, false);
  const fresh = await join(input);
  t.after(() => leaveRoom(fresh.token));
  assert.notEqual(first.roomId, fresh.roomId);
  assert.equal((await roomSnapshot(fresh)).code, "");
  assert.equal((await joinRoom({ ...input, token: first.token })).status, 401);
  assert.equal(await connectMember(first.token, randomUUID()), undefined);
  await leaveRoom(first.token);
  assert.equal((await roomStatus(input.roomId)).exists, true);

  await disconnectMember(fresh.token, fresh.connectionId);
  await getDb().update(roomMembers).set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(roomMembers.id, fresh.memberId));
  await sweepRooms();
  assert.equal((await roomStatus(input.roomId)).exists, false);
});

integration("a runner failure is shared and releases the room for another run", async (t) => {
  const input = room();
  const first = await join(input);
  t.after(() => leaveRoom(first.token));
  const second = await join(input);
  t.after(() => leaveRoom(second.token));
  await applyMessage(first.token, first.connectionId, {
    type: "edit", epoch: 0, revision: 0, code: "print(42)", language: "python",
  });

  const { execute } = await import("./runner.js");
  const previousUrl = process.env.SANDBOX_PROJECT_ID;
  delete process.env.SANDBOX_PROJECT_ID;
  t.after(() => {
    if (previousUrl !== undefined) process.env.SANDBOX_PROJECT_ID = previousUrl;
  });
  t.mock.method(console, "error", () => {});
  assert.deepEqual(await runRoom({ token: first.token, epoch: 0, revision: 1 }, execute), {
    version: (await roomSnapshot(second)).version,
    output: "Code execution is currently unavailable.",
  });
  const snapshot = await roomSnapshot(second);
  assert.equal(snapshot.output, "Code execution is currently unavailable.");
  assert.equal(snapshot.running, false);
  assert.deepEqual(await runRoom({ token: second.token, epoch: 0, revision: 1 }, async () => "42"), { output: "42", version: (await roomSnapshot(second)).version });
});

integration("heartbeat renews a lapsed connection while the room row is locked", async (t) => {
  const member = await join(room());
  t.after(() => leaveRoom(member.token));
  await getDb().update(roomMembers).set({ connectedUntil: sql`now() - interval '1 second'` })
    .where(eq(roomMembers.id, member.memberId));
  assert.deepEqual(await roomSnapshot(member), { reconnecting: true });

  await withMember(member.token, async (tx) => {
    // A competing renewal should succeed before this transaction releases its room lock.
    await tx.execute(sql`set local idle_in_transaction_session_timeout = '2s'`);
    assert.equal(await renewMember(member.token, member.connectionId), true);
  });
  assert.equal((await roomSnapshot(member)).self, member.memberId);

  const replacement = await attach(member.token);
  assert.equal(await renewMember(member.token, member.connectionId), false);
  assert.deepEqual(await roomSnapshot(member), { replaced: true });
  await getDb().update(roomMembers).set({
    connectedUntil: sql`now() - interval '1 second'`,
  }).where(eq(roomMembers.id, member.memberId));
  assert.deepEqual(await roomSnapshot(member), { replaced: true });
  await getDb().update(roomMembers).set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(roomMembers.id, member.memberId));
  assert.equal(await renewMember(replacement.token, replacement.connectionId), false);
  assert.equal(await roomSnapshot(replacement), undefined);
});

integration("a concurrent join and final leave always leave the joining member in a room", async (t) => {
  const input = room();
  const first = await join(input);
  t.after(() => leaveRoom(first.token));
  const [second] = await Promise.all([join(input), leaveRoom(first.token)]);
  t.after(() => leaveRoom(second.token));
  assert.equal((await roomSnapshot(second)).people.length, 1);
  assert.equal((await roomSnapshot(second)).owner, second.memberId);
  await leaveRoom(second.token);
  assert.equal((await roomStatus(input.roomId)).exists, false);
});

integration("a room with no active leases starts fresh before the cleanup job runs", async (t) => {
  const input = room();
  const first = await join(input);
  t.after(() => leaveRoom(first.token));
  await applyMessage(first.token, first.connectionId, {
    type: "edit", epoch: 0, revision: 0, code: "previous code", language: "javascript",
  });
  await runRoom({ token: first.token, epoch: 0, revision: 1 }, async () => "previous output");
  await disconnectMember(first.token, first.connectionId);
  await getDb().update(roomMembers).set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(roomMembers.id, first.memberId));

  assert.deepEqual(await roomStatus(input.roomId), { exists: false, name: "" });
  assert.equal((await joinRoom({ ...input, token: first.token })).status, 401);
  const fresh = await join({ ...input, roomName: "New room" });
  t.after(() => leaveRoom(fresh.token));
  assert.notEqual(fresh.roomId, first.roomId);
  const snapshot = await roomSnapshot(fresh);
  assert.equal(snapshot.owner, fresh.memberId);
  assert.equal(snapshot.code, "");
  assert.equal(snapshot.output, "");
});

integration("Stream revocation is retried after a member has been removed", async (t) => {
  const input = room();
  const departed = await join(input);
  const remaining = await join(input);
  t.after(async () => {
    await leaveRoom(departed.token);
    await leaveRoom(remaining.token);
    await getDb().delete(syncCleanup).where(eq(syncCleanup.id, departed.roomId));
  });
  await getDb().insert(syncCleanup).values({
    id: departed.roomId,
    users: [departed.memberId, remaining.memberId],
    expires: new Date(),
  });
  assert.equal(await leaveRoom(departed.token), departed.roomId);

  const calls = [];
  let failChat = true;
  const mock = (id) => {
    assert.equal(id, departed.roomId);
    return {
      channel: {
        async update({ remove_members }) {
          assert.deepEqual(remove_members, [departed.memberId]);
          calls.push("chat");
          if (failChat) throw new Error("Stream unavailable");
        },
      },
      call: {
        async updateCallMembers({ remove_members }) {
          assert.deepEqual(remove_members, [departed.memberId]);
          calls.push("video");
        },
        async blockUser({ user_id }) {
          assert.equal(user_id, departed.memberId);
          calls.push("block");
        },
        async kickUser({ user_id }) {
          assert.equal(user_id, departed.memberId);
          calls.push("kick");
        },
      },
    };
  };
  await assert.rejects(release(departed.roomId, mock), /will retry/);
  failChat = false;
  await release(undefined, mock);
  await release(undefined, mock);
  assert.deepEqual(calls, ["chat", "block", "video", "kick", "chat", "block", "video", "kick"]);
  const [tracked] = await getDb().select().from(syncCleanup)
    .where(eq(syncCleanup.id, departed.roomId));
  assert.deepEqual(tracked.releasedUsers, [departed.memberId]);
  assert.deepEqual(tracked.users, [departed.memberId, remaining.memberId]);
});

integration("only the current revision runs and late results cannot replace newer output", async (t) => {
  const first = await join(room());
  t.after(() => leaveRoom(first.token));
  const request = { token: first.token, epoch: 0, revision: 1 };
  await applyMessage(first.token, first.connectionId, {
    type: "edit", epoch: 0, revision: 0, code: "42", language: "javascript",
  });
  const unused = t.mock.fn();
  for (const stale of [{ epoch: 1 }, { revision: 0 }, { revision: undefined }, { epoch: undefined }]) {
    assert.equal((await runRoom({ ...request, ...stale }, unused)).status, 409);
  }
  const legacy = await runRoom({ token: first.token }, async ({ code }) => code);
  assert.equal(legacy.output, "42");
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const old = runRoom(request, () => {
    started.resolve();
    return finish.promise;
  });
  await started.promise;
  assert.equal((await runRoom(request, unused)).status, 409);
  assert.equal(unused.mock.callCount(), 0);
  await getDb().update(rooms).set({ runUntil: sql`now() - interval '1 second'` })
    .where(eq(rooms.id, first.roomId));
  assert.equal((await runRoom(request, async () => "new")).output, "new");
  finish.resolve("old");
  assert.equal((await old).status, 409);
  assert.equal((await roomSnapshot(first)).output, "new");
  const deleted = await runRoom(request, async () => {
    await leaveRoom(first.token);
    return "removed";
  });
  assert.equal(deleted.status, 409);
});

integration("participant and room run limits count only accepted starts in the last minute", async (t) => {
  const input = room();
  const members = [];
  for (let i = 0; i < 3; i++) {
    const member = await join(input);
    members.push(member);
    t.after(() => leaveRoom(member.token));
  }
  const [first, second, third] = members;
  await applyMessage(first.token, first.connectionId, {
    type: "edit", epoch: 0, revision: 0, code: "42", language: "javascript",
  });
  const run = ({ token }) => runRoom({ token, epoch: 0, revision: 1 }, async () => "42");
  for (const participant of [first, second]) {
    for (let i = 0; i < 5; i++) assert.equal((await run(participant)).output, "42");
    assert.equal((await run(participant)).status, 429);
  }
  assert.equal((await run(third)).status, 429);
  await getDb().update(rooms).set({ recentRuns: Array(10).fill({ member: first.memberId, time: 0 }) })
    .where(eq(rooms.id, first.roomId));
  assert.equal((await run(first)).output, "42");
});
