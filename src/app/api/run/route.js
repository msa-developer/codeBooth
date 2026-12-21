import { runRoom } from "@/services/activeRooms";
import { roomPost } from "@/services/roomHttp";

export const maxDuration = 30;

async function execute({ code, language }) {
  if (!process.env.RUNNER_URL) throw new Error("Missing RUNNER_URL");
  const response = await fetch(process.env.RUNNER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      language: language === "cpp" ? "c++" : language,
      version: "*",
      files: [{ content: code }],
    }),
  });
  const { run, compile, message } = await response.json();
  return run?.output || compile?.output || message || "Finished without output.";
}

export const POST = roomPost(({ token }) => runRoom(token, execute));
