import { randomUUID } from "node:crypto";
export function createRooms({
  expireMs = 30000,
  release = () => {},
  close = () => {},
} = {}) {
  const rooms = new Map(),
    sessions = new Map();
  function send(p, event) {
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(event));
  }
  function snapshot(p) {
    const { people, state } = p.room;
    return {
      ...state,
      self: p.id,
      people: Array.from(people.values(), ({ id, name, hand, ws }) => ({
        id,
        name,
        hand,
        online: !!ws,
      })),
    };
  }
  function broadcast(r, event) {
    for (const p of r.people.values()) send(p, event || snapshot(p));
  }
  function transfer(r, id) {
    clearTimeout(r.timer);
    r.state.typing = false;
    r.state.owner = id;
    r.state.epoch++;
  }
  function leave(p) {
    if (!sessions.delete(p.token)) return;
    const r = p.room,
      s = r.state;
    clearTimeout(p.timeout);
    r.people.delete(p.id);
    p.ws?.close(4001);
    if (!r.people.size) {
      rooms.delete(r.key);
      clearTimeout(r.timer);
      r.closed = true;
      r.key = r.name = "";
      s.code = s.output = s.owner = s.presenter = "";
      close(r);
      return;
    }
    if (s.owner === p.id)
      transfer(
        r,
        [...r.people.values()].find((x) => x.ws)?.id ||
          r.people.keys().next().value,
      );
    if (s.presenter === p.id) s.presenter = null;
    broadcast(r);
    release(p);
  }
  function expire(p) {
    p.timeout = setTimeout(() => leave(p), expireMs);
    p.timeout.unref();
  }
  function join({ roomId, roomName, username, token }) {
    if (
      ![roomId, roomName, username].every(
        (v) => typeof v === "string" && v.trim() && v.length <= 100,
      )
    )
      return;
    const old = sessions.get(token);
    if (
      old?.room.key === roomId &&
      old.room.name === roomName &&
      old.name === username
    )
      return old;
    let r = rooms.get(roomId);
    if (r && r.name !== roomName) return;
    const id = randomUUID();
    if (!r) {
      r = {
        id: randomUUID(),
        key: roomId,
        name: roomName,
        people: new Map(),
        queue: Promise.resolve(),
        state: {
          owner: id,
          epoch: 0,
          revision: 0,
          code: "",
          language: "javascript",
          output: "",
          running: false,
          presenter: null,
        },
      };
      rooms.set(roomId, r);
    }
    const p = { id, name: username, room: r, token: randomUUID() };
    sessions.set(p.token, p);
    r.people.set(id, p);
    expire(p);
    broadcast(r);
    return p;
  }
  function connect(p, ws) {
    const r = p.room,
      s = r.state;
    clearTimeout(p.timeout);
    p.ws?.close(4002);
    p.ws = ws;
    broadcast(r);
    ws.on("close", () => {
      if (p.ws !== ws || !sessions.has(p.token)) return;
      p.ws = null;
      if (s.presenter === p.id) s.presenter = null;
      expire(p);
      broadcast(r);
    });
    ws.on("message", (raw) => {
      if (p.ws !== ws || !sessions.has(p.token)) return;
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (!m) return;
      if (m.type === "take" && m.epoch === s.epoch && p.id !== s.owner)
        transfer(r, p.id);
      else if (
        m.type === "edit" &&
        p.id === s.owner &&
        m.epoch === s.epoch &&
        m.revision === s.revision &&
        typeof m.code === "string" &&
        m.code.length <= 100000 &&
        ["javascript", "python", "cpp", "java"].includes(m.language)
      ) {
        s.code = m.code;
        s.language = m.language;
        s.revision++;
        s.typing = true;
        clearTimeout(r.timer);
        r.timer = setTimeout(() => {
          s.typing = false;
          broadcast(r);
        }, 1200);
      } else if (m.type === "hand") p.hand = !p.hand;
      else if (m.type === "share" && !s.presenter) s.presenter = p.id;
      else if (m.type === "stop" && s.presenter === p.id) s.presenter = null;
      else if (m.type === "emoji" && ["👍", "🎉", "❤️", "😂"].includes(m.emoji))
        return broadcast(r, { emoji: m.emoji, by: p.name });
      else return send(p, { ...snapshot(p), rejected: true });
      broadcast(r);
    });
  }
  async function run(p, execute) {
    const r = p.room,
      s = r.state;
    if (!p.ws || s.running || !s.code.trim()) return false;
    s.running = true;
    s.output = "Running for " + p.name;
    broadcast(r);
    try {
      const result = await execute({ code: s.code, language: s.language });
      if (!r.closed) s.output = String(result).slice(0, 65536);
    } catch {
      if (!r.closed)
        s.output = "Execution unavailable. Check the runner configuration.";
    } finally {
      s.running = false;
      broadcast(r);
    }
    return true;
  }
  return { rooms, sessions, join, connect, leave, run };
}
