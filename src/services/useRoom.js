import { applySnapshot, disconnect, leaveAfterSync, queueEdit, waitForSync } from "./editSync.js";
import { useState, useEffect, useRef } from "react";
import { getRoomName } from "./username";
export async function post(path, body) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
    signal: AbortSignal.timeout(path === "rooms/join" ? 8000 : 30000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const error = new Error(data?.error || "Room request failed");
    error.status = res.status;
    throw error;
  }
  return data;
}
export function useRoom(roomId, notify) {
  const [state, set] = useState(),
    [online, status] = useState(false),
    [error, fail] = useState(""),
    [session, setSession] = useState();
  const viewRef = useRef(null);
  const ref = useRef({}),
    key = "sync:" + roomId;
  useEffect(() => {
    const token = sessionStorage.getItem(key);
    if (!token || !getRoomName()) {
      location.replace("/");
      return;
    }
    let done = false,
      attempts = 0,
      hasSnapshot = false,
      handshake,
      timer,
      ws;
    const current = ref.current;
    current.token = token;

    function connect() {
      if (done) return;
      if (current.leaving) {
        timer = setTimeout(connect, 1000);
        return;
      }
      setSession({ token, creating: sessionStorage.getItem("creatingRoom") === roomId });
      const socket = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/collaboration",
      );
      ws = current.ws = socket;
      handshake = setTimeout(() => socket.close(), 8000);
      socket.onopen = () => socket.send(token);
      socket.onmessage = (e) => {
        if (done) return;
        const data = JSON.parse(e.data);
        if (data.view) {
          const viewSeq = data.view.seq;
          if (current.state?.owner === data.owner && current.state.epoch === data.view.epoch &&
            (!Number.isInteger(viewSeq) || current.viewEpoch !== data.view.epoch ||
              viewSeq > current.viewSeq)) {
            if (Number.isInteger(viewSeq)) {
              current.viewEpoch = data.view.epoch;
              current.viewSeq = viewSeq;
            }
            viewRef.current?.(data.view);
          }
          return;
        }
        if (data.live) {
          const s = current.state;
          if (s && s.owner !== s.self && s.owner === data.from &&
            s.epoch === data.live.epoch &&
            typeof data.live.code === "string" && data.live.code.length <= 100000 &&
            ["javascript", "python", "cpp", "java"].includes(data.live.language)) {
            current.live = { owner: data.from, epoch: data.live.epoch,
              code: data.live.code, language: data.live.language };
            if (s.code !== data.live.code || s.language !== data.live.language)
              set(current.state = { ...s, code: data.live.code, language: data.live.language });
          }
          return;
        }
        if (data.emoji) return notify(data.by + "  " + data.emoji);
        clearTimeout(handshake);
        if (!hasSnapshot) sessionStorage.removeItem("creatingRoom");
        hasSnapshot = true;
        attempts = 0;
        const last = current.state;
        // HTTP can deliver the final output before an older socket snapshot.
        if (last && last.version > data.version) {
          data.output = last.output;
          data.running = last.running;
          data.version = last.version;
        }
        if (
          last?.self === data.self &&
          last.owner === data.self &&
          data.owner !== data.self
        )
          notify(
            data.people.find((p) => p.id === data.owner)?.name +
              " took editing control.",
          );
        applySnapshot(current, data, send);
        set(data);
        status(true);
      };
      socket.onclose = (e) => {
        clearTimeout(handshake);
        if (done) return;
        status(false);
        disconnect(current);
        if (e.code === 4001) {
          if (current.leaving) return;
          sessionStorage.removeItem(key);
          return fail("Your room session has expired. Return home to join again.");
        }
        if (e.code === 4002)
          return fail("This session is open in another tab.");
        if (++attempts >= 6 && !hasSnapshot)
          return fail("Couldn’t connect to the room. Check your connection and try again.");
        timer = setTimeout(connect, Math.min(5000, 1000 * attempts));
      };
    }
    timer = setTimeout(connect, 0);
    return () => {
      done = true;
      clearTimeout(timer);
      clearTimeout(handshake);
      ws?.close();
    };
  }, [key, notify, roomId]);
  function send(type, fields = {}) {
    const { ws, state, leaving } = ref.current;
    if (ws?.readyState === 1 && state && (!leaving || type === "edit"))
      ws.send(
        JSON.stringify({
          type,
          epoch: state.epoch,
          revision: state.revision,
          ...fields,
        }),
      );
  }
  function edit(code, language) {
    const c = ref.current,
      s = c.state;
    if (!s || s.self !== s.owner || c.leaving || c.ws?.readyState !== 1) return;
    if (code === s.code && language === s.language) return;
    if (code.length > 100000) {
      notify("Code limit is 100,000 characters");
      set({ ...s });
      return;
    }
    send("live", { code, language });
    queueEdit(c, code, language, send);
    set(c.state);
  }
  async function run(onSync) {
    const c = ref.current;
    const target = c.state;
    if (!target?.code.trim()) return;
    await waitForSync(c, target, onSync);
    const { output, version } = await post("run", {
      token: c.token, epoch: target.epoch, revision: target.revision,
    });
    if (c.state && version > c.state.version) {
      c.state = { ...c.state, output, version, running: false };
      set(c.state);
    }
  }
  async function leave() {
    if (ref.current.leaving) return;
    const room = ref.current;
    try {
      await leaveAfterSync(room, () => post("rooms/leave", { token: room.token }));
    } catch (error) {
      notify(error.message);
      return false;
    }
    sessionStorage.removeItem(key);
    sessionStorage.removeItem("roomName");
    sessionStorage.removeItem("username");
    location.replace("/");
  }
  return { viewRef, state, error, online, edit, run, leave, send, ...session };
}
