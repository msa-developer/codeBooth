export function queueEdit(room, code, language, send) {
  const { state, ack } = room;
  const idle = state.revision === ack;
  if (idle) send("edit", { code, language });
  // Reserve one revision for the in-flight edit and one for the latest draft.
  room.state = { ...state, code, language, revision: ack + (idle ? 1 : 2) };
}

export function applySnapshot(room, data, send) {
  const { state: last, ack } = room;
  room.ack = data.revision;
  if (
    !data.rejected &&
    last?.self === data.self &&
    last.epoch === data.epoch &&
    last.revision > data.revision &&
    data.owner === data.self
  ) {
    const { code, language, revision } = last;
    if (data.revision > ack) {
      send("edit", { code, language, revision: data.revision });
    }
    Object.assign(data, { code, language, revision });
  }
  room.state = data;
}

export async function waitForSync(c, target, onSync) {
  const deadline = Date.now() + 20_000;
  if (c.ack !== target.revision) onSync(true);
  while (c.state && c.state.epoch === target.epoch &&
    c.state.revision === target.revision && c.ack < target.revision && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  if (c.state?.epoch !== target.epoch || c.ack !== target.revision ||
      c.state.revision !== target.revision || c.state.code !== target.code ||
      c.state.language !== target.language) {
    throw new Error("Code is still syncing. Please try again.");
  }
  onSync(false);
}
