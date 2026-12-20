import { cpSync } from "node:fs";
cpSync("node_modules/monaco-editor/min/vs", "public/monaco/vs", {
  recursive: true,
  force: true,
});
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";
import { createRooms } from "./src/services/rooms.js";
import {
  authorize,
  release,
  close,
  heartbeat,
} from "./src/services/resources.js";
const dev = process.env.NODE_ENV !== "production",
  port = Number(process.env.PORT || 5001);
const app = next({ dev, port });
await app.prepare();
const handle = app.getRequestHandler(),
  upgrade = app.getUpgradeHandler();
const hub = createRooms({ release, close });
const wss = new WebSocketServer({ noServer: true, maxPayload: 650000 });
const paths = [
  "/api/rooms/status",
  "/api/rooms/join",
  "/api/rooms/leave",
  "/api/stream/token",
  "/api/run",
];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!paths.includes(url.pathname)) return handle(req, res);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  function send(data, status = 200) {
    res.writeHead(status);
    res.end(JSON.stringify(data));
  }
  try {
    if (req.method === "GET" && url.pathname === paths[0]) {
      const room = hub.rooms.get(url.searchParams.get("roomId"));
      return send({ exists: !!room, name: room?.name || "" });
    }
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json") ||
      !sameOrigin(req)
    )
      return send({}, 403);
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2048) return send({}, 413);
    }
    const body = JSON.parse(raw);
    if (url.pathname === paths[1]) {
      const p = hub.join(body);
      return p
        ? send({ token: p.token })
        : send(
            {
              error:
                "Check your room name and ID. Fields must be 1–100 characters.",
            },
            409,
          );
    }
    const p = hub.sessions.get(body.token);
    if (!p) return send({}, 401);
    if (url.pathname === paths[2]) {
      hub.leave(p);
      return send({});
    }
    if (!p.ws) return send({}, 403);
    if (url.pathname === paths[3]) {
      const auth = await authorize(p);
      return hub.sessions.has(body.token) ? send(auth) : send({}, 401);
    }
    const ran = await hub.run(p, execute);
    return send({ output: p.room.state.output }, ran ? 200 : 409);
  } catch (e) {
    send(
      { error: "Request unavailable" },
      e instanceof SyntaxError ? 400 : 503,
    );
  }
});
function sameOrigin(req) {
  return (
    !req.headers.origin || new URL(req.headers.origin).host === req.headers.host
  );
}
server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/collaboration") return upgrade(req, socket, head);
  try {
    if (!sameOrigin(req)) return socket.destroy();
  } catch {
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const timer = setTimeout(() => ws.terminate(), 5000);
    ws.on("error", () => ws.terminate());
    ws.on("pong", () => (ws.waiting = false));
    ws.once("message", (raw) => {
      clearTimeout(timer);
      const p = hub.sessions.get(raw.toString());
      if (!p) return ws.close(4001);
      hub.connect(p, ws);
    });
  });
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.waiting) ws.terminate();
    else {
      ws.waiting = true;
      ws.ping();
    }
  }
}, 10000).unref();
setInterval(() => heartbeat([...hub.rooms.values()]), 30000).unref();
server.listen(
  port,
  process.env.TRUSTED_LOCAL_RUN === "1" ? "127.0.0.1" : undefined,
  () => console.log("Sync listening on", port),
);

async function execute({ language, code }) {
  if (process.env.RUNNER_URL) {
    const response = await fetch(process.env.RUNNER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        language: language === "cpp" ? "c++" : language,
        version: "*",
        files: [{ content: code }],
      }),
    });
    const { run, compile, message } = await response.json();
    return (
      run?.output || compile?.output || message || "Finished without output."
    );
  }
  if (
    process.env.TRUSTED_LOCAL_RUN === "1" &&
    !process.env.STREAM_API_SECRET &&
    !process.env.DATABASE_URL &&
    !process.env.INNGEST_SIGNING_KEY &&
    !process.env.INNGEST_EVENT_KEY
  ) {
    const { localRun } = await import("./src/services/localRun.js");
    const result = await localRun({ language, code });
    return result.stdout + result.stderr || "Finished without output.";
  }
  throw Error();
}
