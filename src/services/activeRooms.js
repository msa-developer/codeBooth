import { randomUUID } from "node:crypto";
import { and, asc, eq, exists, gt, lte, sql } from "drizzle-orm";
import { getDb } from "./db.server.js";
import { rooms, roomMembers, syncCleanup } from "./schema.js";

export const roomEvents = "codebooth_room";
const now = sql`clock_timestamp()`;
const grace = sql`clock_timestamp() + interval '30 seconds'`;
const connectionLease = sql`clock_timestamp() + interval '25 seconds'`;
const sessionLease = sql`clock_timestamp() + interval '55 seconds'`;
const uuid = (v) => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const active = gt(roomMembers.expiresAt, now);
const connected = gt(roomMembers.connectedUntil, now);
const roomMembersOf = (id) => eq(roomMembers.roomId, id);
const roomIs = (id) => eq(rooms.id, id);
const memberIs = (id) => eq(roomMembers.id, id);

async function notify(tx, room, event = {}) {
  await tx.execute(sql`select pg_notify(${roomEvents}, ${JSON.stringify({
    roomId: room.id, version: room.version, ...event,
  })})`);
}

async function update(tx, room, values = {}) {
  const [updated] = await tx.update(rooms)
    .set({ ...values, version: sql`${rooms.version} + 1` })
    .where(roomIs(room.id)).returning();
  await notify(tx, updated);
}

export async function roomStatus(publicId) {
  if (typeof publicId !== "string" || publicId.length > 100 || publicId.includes("\0")) {
    return { exists: false, name: "" };
  }
  const db = getDb();
  const [room] = await db.select({ name: rooms.name }).from(rooms)
    .where(and(eq(rooms.publicId, publicId), exists(
      db.select({ id: roomMembers.id }).from(roomMembers)
        .where(and(roomMembersOf(rooms.id), active)),
    )));
  return { exists: !!room, name: room?.name || "" };
}

export async function joinRoom({ roomId, roomName, username, token }) {
  if (![roomId, roomName, username].every(
    (v) => typeof v === "string" && v.trim() && v.length <= 100 && !v.includes("\0"),
  )) return { status: 409 };

  return getDb().transaction(async (tx) => {
    // Serialize creation even when there is no row to lock yet.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${roomId}, 0))`);
    let [room] = await tx.select().from(rooms).where(eq(rooms.publicId, roomId)).for("update");
    if (token != null) {
      if (!room || !uuid(token)) return { status: 401 };
      const [member] = await tx.select({ token: roomMembers.token }).from(roomMembers)
        .where(and(roomMembersOf(room.id), active, eq(roomMembers.token, token),
          eq(roomMembers.name, username)));
      if (!member) return { status: 401 };
      return room.name === roomName ? { ...member, created: false } : { status: 409 };
    }

    if (room) room = await prune(tx, room);
    if (room && room.name !== roomName) return { status: 409 };
    const id = randomUUID();
    const created = !room;
    if (created) {
      [room] = await tx.insert(rooms).values({ publicId: roomId, name: roomName, owner: id }).returning();
    }
    const [member] = await tx.insert(roomMembers)
      .values({ id, roomId: room.id, name: username, expiresAt: grace })
      .returning({ token: roomMembers.token });
    await update(tx, room);
    return { ...member, created };
  });
}

export async function withMember(token, job, { connectionId, includeExpired = false } = {}) {
  if (!uuid(token)) return;
  return getDb().transaction(async (tx) => {
    const [session] = await tx.select({ roomId: roomMembers.roomId }).from(roomMembers)
      .where(eq(roomMembers.token, token));
    if (!session) return;
    const [room] = await tx.select().from(rooms).where(roomIs(session.roomId)).for("update");
    if (!room) return;
    const [member] = await tx.select({ ...memberColumns, online: sql`coalesce(${connected}, false)` })
      .from(roomMembers).where(and(roomMembersOf(room.id), eq(roomMembers.token, token),
        includeExpired ? undefined : active));
    if (!member || (connectionId && (member.connectionId !== connectionId || !member.online))) return;
    return job(tx, room, member);
  });
}

// Keep tokens and lease timestamps out of snapshots sent to peers.
const memberColumns = {
  id: roomMembers.id,
  name: roomMembers.name,
  hand: roomMembers.hand,
  connectionId: roomMembers.connectionId,
  chat: roomMembers.chat,
  video: roomMembers.video,
};

export async function connectMember(token, connectionId) {
  if (!uuid(token) || !uuid(connectionId)) return;
  // Two statements instead of a locked transaction: claim the lease, then
  // bump + notify the room in one CTE. Snapshot revalidates replaced/reconnecting.
  const [member] = await getDb().update(roomMembers).set({
    connectionId, connectedUntil: connectionLease, expiresAt: sessionLease,
  }).where(and(eq(roomMembers.token, token), active))
    .returning({ id: roomMembers.id, roomId: roomMembers.roomId });
  if (!member) return;
  await getDb().execute(sql`
    WITH u AS (
      UPDATE rooms SET version = ${rooms.version} + 1 WHERE id = ${member.roomId}
      RETURNING id, version
    )
    SELECT pg_notify(${roomEvents}, json_build_object('roomId', u.id, 'version', u.version)::text) FROM u
  `);
  return { roomId: member.roomId, memberId: member.id };
}

export async function renewMember(token, connectionId) {
  if (!uuid(token) || !uuid(connectionId)) return false;
  // The current connection can renew throughout the session lease.
  const [renewed] = await getDb().update(roomMembers)
    .set({ connectedUntil: connectionLease, expiresAt: sessionLease })
    .where(and(eq(roomMembers.token, token), eq(roomMembers.connectionId, connectionId), active))
    .returning({ id: roomMembers.id });
  return !!renewed;
}

export async function disconnectMember(token, connectionId) {
  return withMember(token, async (tx, room, member) => {
    if (member.connectionId !== connectionId) return;
    await tx.update(roomMembers).set({
      connectionId: null, connectedUntil: null, expiresAt: grace,
    }).where(memberIs(member.id));
    await update(tx, room);
  });
}

export async function roomSnapshot({ roomId, memberId, connectionId }) {
  // One statement instead of a repeatable-read transaction: same consistency
  // for room + roster, one round-trip instead of BEGIN/select/select/COMMIT.
  const result = await getDb().execute(sql`
    SELECT r.owner, r.epoch, r.revision, r.version, r.code, r.language,
      r.output, r.run_id AS "runId", r.run_until AS "runUntil",
      r.typing_until AS "typingUntil",
      COALESCE((SELECT json_agg(json_build_object(
        'id', m.id, 'name', m.name, 'hand', m.hand,
        'online', coalesce(m.connected_until > clock_timestamp(), false),
        'connectionId', m.connection_id,
        'active', m.expires_at > clock_timestamp()
      ) ORDER BY m.joined_at) FROM room_members m WHERE m.room_id = r.id), '[]'::json) AS people
    FROM rooms r WHERE r.id = ${roomId}
  `);
  const room = (result.rows ?? result)[0];
  if (!room) return;
  const people = room.people;
  const self = people.find((p) => p.id === memberId);
  if (!self?.active) return;
  if (self.connectionId && self.connectionId !== connectionId) return { replaced: true };
  if (!self.online) return { reconnecting: true };
  const { owner, epoch, revision, version, code, language } = room;
  const running = !!room.runUntil && room.runUntil > Date.now();
  return {
    owner, epoch, revision, version, code, language, running, self: self.id,
    output: !running && room.runId ? "Execution timed out." : room.output,
    typing: !!room.typingUntil && room.typingUntil > Date.now(),
    people: people.map(({ id, name, hand, online }) => ({ id, name, hand, online })),
  };
}

async function prune(tx, room, memberId) {
  const removed = await tx.delete(roomMembers).where(and(roomMembersOf(room.id), memberId
    ? sql`(${roomMembers.id} = ${memberId} OR ${roomMembers.expiresAt} <= ${now})`
    : lte(roomMembers.expiresAt, now))).returning({ id: roomMembers.id });
  if (!removed.length) return room;
  const people = await tx.select({ id: roomMembers.id, online: sql`coalesce(${connected}, false)` })
    .from(roomMembers).where(roomMembersOf(room.id)).orderBy(asc(roomMembers.joinedAt));
  if (!people.length) {
    await tx.update(syncCleanup).set({ closing: true, expires: now }).where(eq(syncCleanup.id, room.id));
    await tx.delete(rooms).where(roomIs(room.id));
    await notify(tx, { ...room, version: room.version + 1 });
    return;
  }
  const changes = {};
  if (!people.some((p) => p.id === room.owner)) {
    changes.owner = (people.find((p) => p.online) || people[0]).id;
    changes.epoch = room.epoch + 1;
    changes.typingUntil = null;
  }
  await update(tx, room, changes);
  return room;
}

export async function leaveRoom(token) {
  return withMember(token, async (tx, room, member) => {
    const remainingRoom = await prune(tx, room, member.id);
    return remainingRoom?.id;
  }, { includeExpired: true });
}

export async function sweepRooms() {
  const expired = await getDb().selectDistinct({ id: roomMembers.roomId }).from(roomMembers)
    .where(lte(roomMembers.expiresAt, now)).limit(100);
  for (const { id } of expired) {
    await getDb().transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(roomIs(id)).for("update", { skipLocked: true });
      if (room) await prune(tx, room);
    });
  }
}

export async function applyMessage(token, connectionId, message) {
  return withMember(token, async (tx, room, member) => {
    const { type, epoch, revision, code, language, emoji } = message;
    if (type === "take" && epoch === room.epoch && member.id !== room.owner) {
      await update(tx, room, { owner: member.id, epoch: room.epoch + 1, typingUntil: null });
    } else if (type === "edit" && member.id === room.owner && epoch === room.epoch &&
      revision === room.revision && typeof code === "string" && code.length <= 100000 &&
      !code.includes("\0") && ["javascript", "python", "cpp", "java"].includes(language)) {
      await update(tx, room, {
        code, language, revision: room.revision + 1,
        typingUntil: sql`clock_timestamp() + interval '1.2 seconds'`,
      });
    } else if (type === "hand") {
      await tx.update(roomMembers).set({ hand: !member.hand }).where(memberIs(member.id));
      await update(tx, room);
    } else if (type === "emoji" && ["👍", "🎉", "❤️", "😂"].includes(emoji)) {
      await notify(tx, room, { emoji, by: member.name });
    } else return false;
    return true;
  }, { connectionId });
}

export async function runRoom(request, execute) {
  const { token, epoch, revision } = request;
  // Older editor tabs send only a token and run the latest committed code.
  const legacy = Object.keys(request).length === 1 && "token" in request;
  const run = await withMember(token, async (tx, room, member) => {
    if (!member.online) return { status: 403 };
    if (!room.code.trim() || (!legacy && (epoch !== room.epoch || revision !== room.revision))) {
      return { status: 409, error: "Code is still syncing. Please try again." };
    }
    const time = Date.now();
    if (room.runUntil > time) return { status: 409, error: "Code is already running in this room." };
    // The room row lock serializes admission across all function instances.
    const recentRuns = room.recentRuns.filter(run => run.time > time - 60000);
    if (recentRuns.length >= 10 || recentRuns.filter(run => run.member === member.id).length >= 5) {
      return { status: 429, error: "Run limit reached. Try again in a minute." };
    }
    recentRuns.push({ member: member.id, time });
    const runId = randomUUID();
    await update(tx, room, {
      recentRuns, runId, runUntil: sql`clock_timestamp() + interval '30 seconds'`, output: "Running for " + member.name + "…",
    });
    return { roomId: room.id, runId, code: room.code, language: room.language };
  });
  if (!run || run.status) return run || { status: 401 };

  let output;
  try {
    output = String(await execute(run)).replaceAll("\0", "").slice(0, 65536);
  } catch {
    output = "Code execution is currently unavailable.";
  }
  return getDb().transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(roomIs(run.roomId)).for("update");
    if (!room || room.runId !== run.runId) return { status: 409 };
    await update(tx, room, { output, runId: null, runUntil: null });
    return { output, version: room.version + 1 };
  });
}

// Presence is transient. Check the lease and ownership in the same statement
// as NOTIFY, without locking or updating the room on cursor movements.
export async function publishView(token, connectionId, message) {
  const { epoch, anchor, cursor, top, seq } = message;
  const position = (p) => Array.isArray(p) && p.length === 2 &&
    p.every((n) => Number.isInteger(n) && n > 0 && n <= 100001);
  if (!Number.isInteger(epoch) || epoch < 0 || epoch > 2147483647 ||
      ![anchor, cursor, top].every(position)) return;
  const view = JSON.stringify({ epoch, anchor, cursor, top,
    ...(Number.isInteger(seq) && seq >= 0 ? { seq } : {}) });
  await getDb().execute(sql`
    SELECT pg_notify(${roomEvents}, json_build_object(
      'roomId', r.id, 'owner', m.id, 'view', ${view}::json
    )::text)
    FROM rooms r JOIN room_members m ON m.room_id = r.id AND m.id = r.owner
    WHERE m.token = ${token} AND m.connection_id = ${connectionId}
      AND m.connected_until > clock_timestamp() AND r.epoch = ${epoch}
  `);
}
