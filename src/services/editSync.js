export function queueEdit(room, code, language, send) {
  const { state, ack } = room;
  const idle = state.revision === ack;
  if (idle) {
    room.inFlight = { code, language };
    send("edit", room.inFlight);
  }
  // Reserve one revision for the in-flight edit and one for the latest draft.
  room.state = { ...state, code, language, revision: ack + (idle ? 1 : 2) };
}

export function disconnect(room) {
  // A failed reconnect can close again before receiving any snapshot.
  if (room.state && room.state.revision > room.ack) room.draft = room.state;
  room.state = null;
  room.live = undefined;
}

export function applySnapshot(room, data, send) {
  const { ack, inFlight, draft } = room;
  const last = room.state ?? draft;
  room.draft = undefined;
  room.ack = data.revision;
  room.state = data;
  const accepted = data.revision === ack + 1 &&
    data.code === inFlight?.code && data.language === inFlight?.language;
  // Ephemeral live edits arrive before persistence; keep the newest one
  // over older snapshots until the snapshot catches up or control changes.
  if (room.live) {
    const { live } = room;
    if (data.rejected || data.owner === data.self || data.epoch !== live.epoch ||
      data.owner !== live.owner ||
      (data.code === live.code && data.language === live.language))
      room.live = undefined;
    else Object.assign(data, { code: live.code, language: live.language });
  }
  if (
    data.rejected || last?.self !== data.self || last.epoch !== data.epoch ||
    data.owner !== data.self || last.revision <= data.revision ||
    (data.revision !== ack && !accepted)
  ) {
    room.inFlight = undefined;
    return;
  }

  const { code, language } = last;
  // A new connection supersedes the old lease. Rebase the latest draft
  // onto the server revision even if the first edit never arrived.
  if (draft || accepted) {
    room.inFlight = { code, language };
    send("edit", { code, language, revision: data.revision });
    data.revision++;
  } else {
    data.revision = last.revision;
  }
  Object.assign(data, { code, language });
}

export async function leaveAfterSync(room, request) {
  room.leaving = true;
  try {
    const target = room.state ?? room.draft;
    if (target && target.revision > room.ack) await waitForSync(room, target);
    await request();
  } catch (error) {
    room.leaving = false;
    throw error;
  }
}

export async function waitForSync(c, target, onSync) {
  const deadline = Date.now() + 20_000;
  if (c.ack !== target.revision) onSync?.(true);
  while (c.state && c.state.epoch === target.epoch &&
    c.state.revision === target.revision && c.ack < target.revision && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  if (c.state?.epoch !== target.epoch || c.ack !== target.revision ||
      c.state.revision !== target.revision || c.state.code !== target.code ||
      c.state.language !== target.language) {
    throw new Error("Code is still syncing. Please try again.");
  }
  onSync?.(false);
}
