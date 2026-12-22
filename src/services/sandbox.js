import { getVercelOidcToken } from "@vercel/functions/oidc";
import { gzipSync } from "node:zlib";

const limit = 65536;
const notice = "\n[Output truncated at 65,536 characters]";
export const languages = {
  javascript: ["main.js", null, ["node", "main.js"]],
  python: ["main.py", null, ["python3", "main.py"]],
  java: ["Main.java", ["javac", "Main.java"], ["java", "Main"]],
  cpp: ["main.cpp", ["g++", "-std=c++17", "main.cpp", "-o", "main"], ["./main"]],
};

// Single regular file with a fixed ASCII name in a POSIX tar archive.
function archive(name, code) {
  const bytes = Buffer.from(code);
  const tar = Buffer.alloc(1536 + Math.ceil(bytes.length / 512) * 512);
  const octal = (offset, width, n) => tar.write(n.toString(8).padStart(width - 1, "0"), offset);
  tar.write(name);
  octal(100, 8, 0o644);
  octal(108, 8, 1000);
  octal(116, 8, 1000);
  octal(124, 12, bytes.length);
  octal(136, 12, 0);
  tar.fill(32, 148, 156);
  tar.write("0", 156);
  tar.write("ustar\0" + "00", 257);
  octal(148, 7, tar.subarray(0, 512).reduce((sum, byte) => sum + byte, 0));
  tar[154] = 0;
  bytes.copy(tar, 512);
  return gzipSync(tar);
}

async function collect(body) {
  let pending = "", output = "", exitCode, durationMs;
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop();
    if (pending.length > limit * 7) throw new Error("Invalid stream");
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.command) {
        ({ exitCode, durationMs } = event.command);
      } else if (["stdout", "stderr"].includes(event.stream) && typeof event.data === "string") {
        output += event.data.replaceAll("\0", "");
        if (output.length > limit) {
          return { truncated: true, output: output.slice(0, limit - notice.length) + notice };
        }
      } else throw new Error("Invalid command event");
    }
  }
  if (pending.trim() || !Number.isInteger(exitCode)) throw new Error("Incomplete command");
  return { output, exitCode, durationMs };
}

export async function withSandbox(provision, work) {
  const { SANDBOX_TEAM_ID: teamId,
    SANDBOX_PROJECT_ID: projectId, SANDBOX_SNAPSHOT_ID: snapshotId } = process.env;
  if (!teamId || !projectId || (!provision && !snapshotId)) throw new Error("Missing Sandbox configuration");
  const deadline = AbortSignal.timeout(provision ? 300000 : 20000);
  const token = process.env.VERCEL_SANDBOX_TOKEN || await getVercelOidcToken({
    team: teamId, project: projectId, expirationBufferMs: 30000,
  });
  async function post(path, data, signal = deadline) {
    const file = Buffer.isBuffer(data);
    const res = await fetch("https://api.vercel.com/" + path + "?teamId=" + encodeURIComponent(teamId), {
      method: "POST", signal, redirect: "error",
      headers: { Authorization: "Bearer " + token, "Content-Type": file ? "application/gzip" : "application/json" },
      body: file ? data : JSON.stringify(data),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw Object.assign(new Error("Sandbox request failed " + res.status), { status: res.status });
    }
    return res;
  }

  const start = Date.now();
  const { session } = await (await post("v4/sandboxes", {
    projectId, persistent: false, resources: { vcpus: 1 }, timeout: provision ? 300000 : 25000,
    ...(!provision && { source: { type: "snapshot", snapshotId }, networkPolicy: { mode: "deny-all" } }),
  })).json();
  if (!/^sbx_[\w-]+$/.test(session?.id)) throw new Error("Invalid session");
  const path = "v2/sandboxes/sessions/" + session.id + "/";
  let stopped = false;
  try {
    console.info("Sandbox startup ms", Date.now() - start);
    return await work({
      async command([command, ...args], timeout, sudo = false) {
        const response = await post(path + "cmd", { command, args, timeout, sudo, wait: true, logs: true });
        return collect(response.body);
      },
      async upload(name, code) {
        const response = await post(path + "fs/write", archive(name, code));
        await response.body?.cancel();
      },
      async snapshot() {
        const { snapshot } = await (await post(path + "snapshot", { expiration: 0 })).json();
        if (!snapshot?.id) throw new Error("Snapshot failed");
        stopped = true;
        return snapshot.id;
      },
    });
  } finally {
    if (!stopped) {
      try {
        await post(path + "stop", {}, AbortSignal.timeout(4000));
      } catch (error) {
        console.error("Sandbox cleanup failed", error.status);
      }
    }
  }
}

export async function program(box, language, code) {
  const [name, compile, run] = languages[language];
  await box.upload(name, code);
  for (const command of [compile, run].filter(Boolean)) {
    const timeout = command === compile ? 10000 : 3000;
    const { output, exitCode, durationMs, truncated } = await box.command(["setpriv", "--no-new-privs", ...command], timeout);
    console.info(language, command === compile ? "compile ms" : "run ms", durationMs);
    if (truncated) return output;
    if (exitCode === 137 && durationMs >= timeout - 50) return "Execution timed out.";
    if (exitCode) {
      const hint = language === "java" ? " Use class Main with a public static void main(String[] args) method." : "";
      return (output + "\nExit code " + exitCode + hint).trim();
    }
    if (command === run) return output || "Finished without output.";
  }
}
