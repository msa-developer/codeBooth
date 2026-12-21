import { authorize } from "@/services/resources";
import { roomPost } from "@/services/roomHttp";

export const POST = roomPost(({ token }) => authorize(token));
