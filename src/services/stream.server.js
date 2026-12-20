import "server-only";
import { StreamClient } from "@stream-io/node-sdk";

let client;

export function getStreamClient() {
  const { STREAM_API_KEY, STREAM_API_SECRET } = process.env;
  if (!STREAM_API_KEY || !STREAM_API_SECRET) {
    throw new Error("Stream requires STREAM_API_KEY and STREAM_API_SECRET.");
  }

  client ??= new StreamClient(STREAM_API_KEY, STREAM_API_SECRET);
  return client;
}
