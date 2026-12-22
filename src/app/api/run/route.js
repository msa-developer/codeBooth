import { runRoom } from "@/services/activeRooms";
import { roomPost } from "@/services/roomHttp";
import { execute } from "@/services/runner";

export const maxDuration = 30;

export const POST = roomPost((body) => runRoom(body, execute));
