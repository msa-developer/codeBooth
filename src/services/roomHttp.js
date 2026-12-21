export function sameOrigin(origin, host) {
  try {
    return !origin || new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function roomResponse(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function unavailable(error) {
  console.error("Room service unavailable", error.code || error.name);
  return roomResponse({ error: "Room service unavailable. Try again shortly." }, 503);
}

export function roomPost(handler) {
  return async (request) => {
    if (!request.headers.get("content-type")?.startsWith("application/json") ||
      !sameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
      return roomResponse({}, 403);
    }
    try {
      const reader = request.body?.getReader();
      if (!reader) return roomResponse({}, 400);
      const decoder = new TextDecoder();
      let size = 0;
      let raw = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2048) {
          await reader.cancel();
          return roomResponse({}, 413);
        }
        raw += decoder.decode(value, { stream: true });
      }
      let body;
      try {
        body = JSON.parse(raw + decoder.decode());
      } catch {
        return roomResponse({}, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) return roomResponse({}, 400);
      const { status, ...data } = await handler(body);
      return roomResponse(data, status);
    } catch (error) {
      return unavailable(error);
    }
  };
}
