import { withSandbox, program } from "../src/services/sandbox.js";
import { samples } from "./sandbox-samples.mjs";
import assert from "node:assert/strict";

const id = await withSandbox(true, async (box) => {
  for (const cmd of [
    ["apt-get", "update", "-qq"],
    ["apt-get", "install", "-y", "--no-install-recommends", "openjdk-21-jdk-headless", "g++"],
    ["apt-get", "clean"],
    ["rm", "-rf", "/var/lib/apt/lists"],
  ]) {
    const result = await box.command(cmd, 150000, true);
    assert.equal(result.exitCode, 0, result.output.slice(-500));
  }
  for (const tool of ["node", "python3", "javac", "java", "g++"]) {
    const result = await box.command([tool, "--version"], 5000);
    assert.equal(result.exitCode, 0);
    console.log(result.output.split("\n")[0]);
  }
  for (const [language, code] of Object.entries(samples)) {
    assert.equal((await program(box, language, code)).trim(), "42");
  }
  assert.equal((await box.command(["rm", "-f", "main.js", "main.py", "Main.java", "Main.class", "main.cpp", "main"], 3000)).exitCode, 0);
  return box.snapshot();
});
console.log("SANDBOX_SNAPSHOT_ID=" + id);
