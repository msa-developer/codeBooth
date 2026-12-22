import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { samples } from "../../scripts/sandbox-samples.mjs";
import { execute } from "./runner.js";

const request = { language: "javascript", code: samples.javascript };
const unavailable = "Code execution is currently unavailable.";
const config = {
  VERCEL_SANDBOX_TOKEN: "test-secret", SANDBOX_PROJECT_ID: "project",
  SANDBOX_TEAM_ID: "team", SANDBOX_SNAPSHOT_ID: "snapshot",
};
function stream(output, exitCode = 0, durationMs = 5) {
  const bytes = Buffer.from([
    { command: { exitCode: null } }, { stream: "stderr", data: output },
    { command: { exitCode, durationMs } },
  ].map(event => JSON.stringify(event)).join("\n") + "\n");
  return new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 73) controller.enqueue(bytes.subarray(i, i + 73));
      controller.close();
    },
  }));
}
function mock(t, respond) {
  const previous = process.env;
  process.env = { ...previous, ...config };
  t.after(() => { process.env = previous; });
  t.mock.method(console, "error", () => {});
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url).pathname.split("/").at(-1);
    calls.push({ path, ...options });
    if (path === "sandboxes") return Response.json({ session: { id: "sbx_test" } });
    if (path === "cmd") return respond();
    return Response.json({});
  });
  return calls;
}
for (const [language, code] of Object.entries(samples)) {
  test("isolated " + language, async t => {
    const calls = mock(t, () => stream("42"));
    assert.equal(await execute({ language, code }), "42");
    const [create, upload] = calls;
    assert.deepEqual(JSON.parse(create.body), {
      projectId: "project", persistent: false, resources: { vcpus: 1 }, timeout: 25000,
      networkPolicy: { mode: "deny-all" }, source: { type: "snapshot", snapshotId: "snapshot" },
    });
    assert.equal(create.headers.Authorization, "Bearer test-secret");
    assert.equal(gunzipSync(upload.body).subarray(512, 512 + Buffer.byteLength(code)).toString(), code);
    const commands = calls.filter(c => c.path === "cmd").map(c => JSON.parse(c.body));
    assert.equal(commands.length, ["java", "cpp"].includes(language) ? 2 : 1);
    assert.ok(commands.every(c => !c.sudo && c.wait && c.logs && !c.args.includes(code)));
    assert.equal(commands.at(-1).timeout, 3000);
    assert.equal(calls.at(-1).path, "stop");
  });
}
for (const [name, response, expected] of [
  ["runtime error", () => stream("bad", 1), "bad\nExit code 1"],
  ["empty", () => stream(""), "Finished without output."],
  ["timeout", () => stream("", 137, 3001), "Execution timed out."],
  ["network", () => { throw new Error(); }, unavailable],
  ["deadline", () => { throw new DOMException("", "TimeoutError"); }, "Execution timed out."],
  ["invalid JSON", () => new Response("oops\n"), unavailable],
  ["incomplete", () => new Response('{"command":{"exitCode":null}}\n'), unavailable],
  ["unicode", () => stream("a".repeat(10) + "🌍\0"), "a".repeat(10) + "🌍"],
  ...[401, 403, 404, 402, 429].map(status => [String(status), () => new Response("", { status }),
    status === 402 ? "Execution quota exhausted. Try again after the quota resets." :
      status === 429 ? "Runner is busy. Try again shortly." : unavailable]),
]) {
  test(name + " stops sandbox", async t => {
    const calls = mock(t, response);
    assert.equal(await execute(request), expected);
    assert.deepEqual(calls.map(c => c.path), ["sandboxes", "write", "cmd", "stop"]);
    assert.notEqual(calls[0].signal, calls.at(-1).signal);
  });
}
test("compilation failure skips execution", async t => {
  const calls = mock(t, () => stream("wrong class", 1));
  assert.match(await execute({ ...request, language: "java" }), /wrong class.*Use class Main/s);
  assert.equal(calls.length, 4);
});
test("truncates oversized output", async t => {
  mock(t, () => stream("x".repeat(70000)));
  const output = await execute(request);
  assert.equal(output.length, 65536);
  assert.match(output, /Output truncated/);
});
test("rejects unsupported requests and missing configuration before creation", async t => {
  const calls = mock(t);
  assert.equal(await execute({ ...request, language: "constructor" }), unavailable);
  assert.equal(await execute({ ...request, code: "x".repeat(100001) }), unavailable);
  delete process.env.SANDBOX_SNAPSHOT_ID;
  assert.equal(await execute(request), unavailable);
  assert.equal(calls.length, 0);
});
