import { languages, program, withSandbox } from "./sandbox.js";

const unavailable = "Code execution is currently unavailable.";

export async function execute({ code, language }) {
  if (typeof language !== "string" || !Object.hasOwn(languages, language) ||
      typeof code !== "string" || code.length > 100000) return unavailable;
  try {
    return await withSandbox(false, box => program(box, language, code));
  } catch (error) {
    const { status } = error;
    const timeout = status === 504 || error.name === "TimeoutError";
    console.error("Sandbox failure", language, timeout ? "timeout" : "provider", status);
    if (timeout) return "Execution timed out.";
    if (status === 402) return "Execution quota exhausted. Try again after the quota resets.";
    if (status === 429 || status === 503) return "Runner is busy. Try again shortly.";
    return unavailable;
  }
}
