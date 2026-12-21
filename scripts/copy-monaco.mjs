import { cpSync } from "node:fs";

cpSync(
  new URL("../node_modules/monaco-editor/min/vs", import.meta.url),
  new URL("../public/monaco/vs", import.meta.url),
  { recursive: true, force: true },
);
