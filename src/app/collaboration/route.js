import { upgradeWebSocket } from "@vercel/functions";
import { maxPayload, openCollaboration } from "@/services/collaboration";
import { sameOrigin } from "@/services/roomHttp";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export function GET(request) {
  if (!sameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return new Response(null, { status: 403 });
  }
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response(null, { status: 426 });
  }
  return upgradeWebSocket(openCollaboration, { maxPayload });
}
