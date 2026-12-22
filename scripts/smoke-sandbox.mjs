import assert from "node:assert/strict";
import { program, withSandbox } from "../src/services/sandbox.js";
import { samples } from "./sandbox-samples.mjs";

for (const [language, code] of Object.entries(samples)) {
  const start = Date.now();
  const result = await withSandbox(false, box => program(box, language, code));
  assert.equal(result.trim(), "42");
  console.log(language, "total ms", Date.now() - start);
}
