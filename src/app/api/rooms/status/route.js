import { roomStatus } from "@/services/activeRooms";
import { roomResponse, unavailable } from "@/services/roomHttp";

export async function GET(request) {
  try {
    return roomResponse(await roomStatus(request.nextUrl.searchParams.get("roomId")));
  } catch (error) {
    return unavailable(error);
  }
}
