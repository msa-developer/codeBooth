import { joinRoom } from "@/services/activeRooms";
import { roomPost } from "@/services/roomHttp";

export const POST = roomPost(async (body) => {
  const result = await joinRoom(body);
  if (result.status === 409) {
    return { ...result, error: "Check your room name and ID. Fields must be 1–100 characters." };
  }
  if (result.status === 401) return { ...result, error: "Your room session has expired." };
  return result;
});
