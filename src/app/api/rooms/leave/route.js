import { after } from "next/server";
import { leaveRoom } from "@/services/activeRooms";
import { release } from "@/services/resources";
import { roomPost } from "@/services/roomHttp";

export const POST = roomPost(async ({ token }) => {
  const roomId = await leaveRoom(token);
  if (roomId) after(() => release(roomId));
  return {};
});
