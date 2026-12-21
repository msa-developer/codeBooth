import { useState, useEffect, useRef } from "react";
import { getRoomName, getUsername } from "./username";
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
    [token, setToken] = useState();
  const ref = useRef({}),
    key = "sync:" + roomId;
  useEffect(() => {
    const roomName = getRoomName(),
      username = getUsername();
    if (!roomName) {
      location.replace("/");
      return;
    }
    let done = false,
      attempts = 0,
      handshake,
      timer,
      ws;
    const current = ref.current;
    function retry() {
      if (++attempts >= 3)
        return fail(
          "Couldn’t connect to the room. Check your connection and try again.",
        );
      timer = setTimeout(connect, 1000 * attempts);
    }
    async function connect() {
      try {
        const { token } = await post("rooms/join", {
          roomId,
          roomName,
          username,
          token: sessionStorage.getItem(key),
        });
        if (done) return;
        sessionStorage.setItem(key, token);
        current.token = token;
        setToken(token);
        ws = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") +
            location.host +
            "/collaboration",
        );
        current.ws = ws;
        handshake = setTimeout(() => ws.close(), 8000);
        ws.onopen = () => ws.send(token);
        ws.onmessage = (e) => {
          if (done) return;
          const data = JSON.parse(e.data);
          if (data.emoji) return notify(data.by + "  " + data.emoji);
          clearTimeout(handshake);
          attempts = 0;
          const last = current.state;
          if (
            last?.self === data.self &&
            last.owner === data.self &&
            data.owner !== data.self
          )
            notify(
              data.people.find((p) => p.id === data.owner)?.name +
                " took editing control.",
            );
          if (
            !data.rejected &&
            last?.self === data.self &&
            last.epoch === data.epoch &&
            last.revision > data.revision &&
            data.owner === data.self
          ) {
            Object.assign(data, {
              revision: last.revision,
              code: last.code,
              language: last.language,
            });
          }
          current.state = data;
          set(data);
          status(true);
        };
        ws.onclose = (e) => {
          clearTimeout(handshake);
          if (done || current.leaving) return;
          status(false);
          current.state = null;
          if (e.code === 4002)
            return fail("This session is open in another tab.");
          retry();
        };
      } catch (e) {
        if (!done) {
          if (e.status === 404 || e.status === 405)
            return fail(
              "The room service is missing. Restart the Sync server with npm run dev.",
            );
          if (e.status === 409) return fail(e.message);
          if (e.status === 403)
            return fail(
              "The server rejected this room address. Check the site URL.",
            );
          retry();
        }
      }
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
    const { ws, state } = ref.current;
    if (ws?.readyState === 1 && state)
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
    if (!s || s.self !== s.owner) return;
    if (code.length > 100000) {
      notify("Code limit is 100,000 characters");
      set({ ...s });
      return;
    }
    send("edit", { code, language });
    c.state = { ...s, code, language, revision: s.revision + 1 };
    set(c.state);
  }
  async function leave() {
    ref.current.leaving = true;
    sessionStorage.removeItem(key);
    sessionStorage.removeItem("roomName");
    sessionStorage.removeItem("username");
    try {
      await post("rooms/leave", { token: ref.current.token });
    } finally {
      location.replace("/");
    }
  }
  return { state, error, online, edit, leave, send, token };
}
