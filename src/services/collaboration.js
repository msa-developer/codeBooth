import { randomUUID } from "node:crypto";
import pg from "pg";
import { sql } from "drizzle-orm";
import { getDb } from "./db.server.js";
import {
  applyMessage, publishView, connectMember, disconnectMember, renewMember, roomEvents, roomSnapshot,
} from "./activeRooms.js";

export const maxPayload = 650000;

let listener;
// Sockets in this process per room, for instant live-edit relay before the DB write.
const roomSockets = new Map();

// Share one direct PostgreSQL connection across the sockets in this instance.
function ensureListener() {
  if (!listener) {
    const connectionString = process.env.DATABASE_URL_UNPOOLED;
    if (!connectionString || new URL(connectionString).hostname.includes("-pooler")) {
      throw new Error("LISTEN requires a direct DATABASE_URL_UNPOOLED");
    }
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5000 });
    const subscribers = new Set();
    const current = { client, subscribers };
    listener = current;
    const onLoss = () => {
      if (listener !== current) return;
      listener = undefined;
      for (const subscription of subscribers) subscription.lost();
      void client.end().catch(() => {});
    };
    client.on("error", onLoss);
    client.on("end", onLoss);
    client.on("notification", ({ payload }) => {
      let event;
      try {
        event = JSON.parse(payload);
      } catch {
        return;
      }
      for (const sub of subscribers) {
        if (sub.roomId === event?.roomId) sub.receive(event);
      }
    });
    current.ready = client.connect().then(() => client.query("LISTEN " + roomEvents));
    void current.ready.catch(onLoss);
  }
  return listener;
}

// Connect the LISTEN client and one pooled connection at startup, so the
// first room does not pay connection establishment + compute wake-up.
export function warmCollaboration() {
  try { ensureListener(); } catch { return; }
  void getDb().execute(sql`select 1`).catch(() => {});
}

function subscribe(roomId, receive, lost) {
  const current = ensureListener();
  const sub = { roomId, receive, lost };
  current.subscribers.add(sub);
  return {
    ready: current.ready,
    stop() {
      current.subscribers.delete(sub);
      if (current.subscribers.size || listener !== current) return;
      listener = undefined;
      void current.client.end().catch(() => {});
    },
  };
}

export function openCollaboration(ws) {
  const connectionId = randomUUID();
  let token, session, subscription, heartbeat, typingTimer, socketEntry;
  let queue = Promise.resolve();
  let queuedRefresh = false;
  let pendingMessages = 0;
  const handshake = setTimeout(() => ws.close(1008), 5000);
  const send = (data) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(data));
  };
  const abort = () => {
    if (ws.readyState === 1) ws.close(1011);
  };
  const enqueue = (work) => {
    queue = queue.then(async () => {
      if (ws.readyState === 1) await work();
    }).catch((error) => {
      console.error("Collaboration operation failed", error.code || error.name);
      abort();
    });
  };

  async function refresh(rejected = false) {
    const snapshot = await roomSnapshot({ ...session, connectionId });
    if (!snapshot || snapshot.replaced) {
      ws.close(snapshot?.replaced ? 4002 : 4001);
      return;
    }
    if (snapshot.reconnecting) {
      ws.close(4003);
      return;
    }
    send(rejected ? { ...snapshot, rejected } : snapshot);
    clearTimeout(typingTimer);
    if (snapshot.typing) {
      typingTimer = setTimeout(() => enqueue(() => refresh()), 1200);
    }
  }

  function queueRefresh() {
    if (queuedRefresh) return;
    queuedRefresh = true;
    enqueue(async () => {
      queuedRefresh = false;
      await refresh();
    });
  }

  // Keep only the newest sample while the database or network is slow.
  let pendingView, viewTimer;
  async function flushView() {
    if (!pendingView || ws.readyState !== 1) {
      viewTimer = undefined;
      return;
    }
    const sample = pendingView;
    pendingView = undefined;
    try {
      await publishView(token, connectionId, sample);
    } catch {
      // Presence loss should never disconnect an editor.
    }
    viewTimer = setTimeout(flushView, 100);
  }

  let pong = true;
  let renewing = false;
  async function beat() {
    if (ws.readyState !== 1) return;
    if (!pong) return ws.terminate();
    pong = false;
    ws.ping();
    if (renewing) return;
    renewing = true;
    try {
      await renewMember(token, connectionId);
      queueRefresh();
    } catch (error) {
      console.error("Collaboration heartbeat failed", error.code || error.name);
      abort();
    } finally {
      renewing = false;
    }
  }

  ws.on("error", () => ws.terminate());
  ws.on("pong", () => { pong = true; });
  ws.once("close", () => {
    clearTimeout(handshake);
    clearTimeout(typingTimer);
    clearInterval(heartbeat);
    clearTimeout(viewTimer);
    if (socketEntry) {
      const peers = roomSockets.get(socketEntry.roomId);
      peers?.delete(socketEntry);
      if (!peers?.size) roomSockets.delete(socketEntry.roomId);
    }
    subscription?.stop();
    // Wait for an in-flight handshake before clearing the lease.
    // If renewal races with disconnect, its connection ID must still match.
    void queue.then(() => token && disconnectMember(token, connectionId)).catch(() => {});
  });
  // Relay live edits straight to peers in this process; persistence stays on the queue below.
  function relayLive(message) {
    if (!session || typeof message.code !== "string" || message.code.length > 100000 ||
      message.code.includes("\0") || !Number.isInteger(message.epoch) ||
      !["javascript", "python", "cpp", "java"].includes(message.language)) return;
    const payload = JSON.stringify({
      live: { code: message.code, language: message.language, epoch: message.epoch },
      from: session.memberId,
    });
    for (const peer of roomSockets.get(session.roomId) ?? [])
      if (peer.ws !== ws && peer.ws.readyState === 1) peer.ws.send(payload);
  }

  // Relay cursor views straight to peers in this process; the DB publish in
  // flushView remains as the cross-instance path. Peers dedupe by seq.
  function relayView(message) {
    if (!session) return;
    const { epoch, anchor, cursor, top, seq } = message;
    const position = (p) => Array.isArray(p) && p.length === 2 &&
      p.every((n) => Number.isInteger(n) && n > 0 && n <= 100001);
    if (!Number.isInteger(epoch) || epoch < 0 || epoch > 2147483647 ||
      !Number.isInteger(seq) || seq < 0 || ![anchor, cursor, top].every(position)) return;
    const payload = JSON.stringify({
      owner: session.memberId,
      view: { epoch, anchor, cursor, top, seq },
    });
    for (const peer of roomSockets.get(session.roomId) ?? [])
      if (peer.ws !== ws && peer.ws.readyState === 1) peer.ws.send(payload);
  }

  ws.on("message", (raw) => {
    if (++pendingMessages > 128) return ws.close(1008);
    let peek;
    try { peek = JSON.parse(raw.toString()); } catch {}
    if (peek?.type === "live") {
      pendingMessages--;
      relayLive(peek);
      return;
    }
    if (peek?.type === "view") {
      pendingMessages--;
      relayView(peek);
      if (session) {
        pendingView = peek;
        viewTimer ??= setTimeout(flushView, 0);
      }
      return;
    }
    enqueue(async () => {
      pendingMessages--;
      if (!token) {
        clearTimeout(handshake);
        token = raw.toString();
        session = await connectMember(token, connectionId);
        if (!session) return ws.close(4001);
        if (ws.readyState !== 1) return;
        socketEntry = { ws, roomId: session.roomId, memberId: session.memberId };
        if (!roomSockets.has(session.roomId)) roomSockets.set(session.roomId, new Set());
        roomSockets.get(session.roomId).add(socketEntry);
        heartbeat = setInterval(beat, 10000);
        subscription = subscribe(session.roomId, (event) => {
          if (event.view) {
            if (event.owner !== session.memberId) send(event);
          } else if (event.emoji) {
            enqueue(() => send({ emoji: event.emoji, by: event.by }));
          } else queueRefresh();
        }, abort);
        // Subscribe before reading state so writes during the handshake are visible.
        await subscription.ready;
        await refresh();
        return;
      }
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!message || typeof message !== "object") return;
      const applied = await applyMessage(token, connectionId, message);
      if (applied !== true) await refresh(true);
    });
  });
}
