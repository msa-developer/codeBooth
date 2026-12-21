import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanup } from "./resources.js";

test("verify deletion jobs, retry partial failures, then delete temporary identities and record", async () => {
  const row = { id: "instance", users: ["member"], tasks: {} };
  const jobs = [];
  const results = {};
  const mock = {
    client: {
      chat: {
        deleteChannels: async (input) => {
          jobs.push(input);
          return { task_id: "chat" };
        },
      },
      getTask: async ({ id }) => results[id] || { status: "running" },
      deleteUsers: async (input) => {
        jobs.push(input);
        return { task_id: "users" };
      },
    },
    call: {
      delete: async (input) => {
        jobs.push(input);
        return { task_id: "video" };
      },
    },
  };
  let removed = false;
  const run = () =>
    cleanup(row, mock, async (statement) => {
      if (statement.queryChunks[0].value[0].startsWith("DELETE"))
        removed = true;
    });
  await run();
  assert.deepEqual(jobs, [
    { cids: ["sync:instance"], hard_delete: true },
    { hard: true },
  ]);
  results.video = { status: "completed" };
  results.chat = {
    status: "completed",
    result: { channels: { instance: { status: "failed" } } },
  };
  await run();
  assert.equal(row.tasks.chat, undefined);
  await run();
  assert.equal(jobs.length, 3);
  assert.equal(removed, false);
  results.chat = { status: "completed" };
  await run();
  assert.deepEqual(jobs[3], {
    user_ids: ["member"],
    user: "hard",
    messages: "hard",
    conversations: "hard",
    files: true,
  });
  await run();
  assert.equal(removed, false);
  results.users = { status: "completed" };
  await run();
  assert.equal(removed, true);
});
