import { after } from "next/server";
import { leaveRoom } from "@/services/activeRooms";
import { release } from "@/services/resources";
import { roomPost } from "@/services/roomHttp";

export const POST = roomPost(async ({ token }) => {
  const members = await leaveRoom(token);
  if (members.length) after(() => release(members));
  return {};
});
