// Next's local server needs a transport adapter for the Vercel WebSocket route.
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";
import { maxPayload, openCollaboration, warmCollaboration } from "./src/services/collaboration.js";
import { sameOrigin } from "./src/services/roomHttp.js";
import { sweepRooms } from "./src/services/activeRooms.js";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 5001);
if (dev) await import("./scripts/copy-monaco.mjs");
// Give Next its own upgrade listener so it leaves the collaboration socket alone.
const nextHttpServer = createServer();
const app = next({ dev, port, httpServer: nextHttpServer });
await app.prepare();
const handle = app.getRequestHandler();
const wss = new WebSocketServer({ noServer: true, maxPayload });
const server = createServer(handle);

server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/collaboration") {
    if (!nextHttpServer.emit("upgrade", req, socket, head)) socket.destroy();
    return;
  }
  if (!sameOrigin(req.headers.origin, req.headers.host)) return socket.destroy();
  wss.handleUpgrade(req, socket, head, openCollaboration);
});

let sweeping = false;
const roomSweep = setInterval(async () => {
  if (sweeping || !process.env.DATABASE_URL) return;
  sweeping = true;
  try {
    await sweepRooms();
  } catch (error) {
    console.error("Room expiry sweep failed", error.code || error.name);
  } finally {
    sweeping = false;
  }
}, 60000);
roomSweep.unref();
server.on("close", () => clearInterval(roomSweep));
warmCollaboration();
server.listen(port, () => console.log("Sync listening on", port));
