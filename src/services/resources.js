import { sql } from "drizzle-orm";
import { getDb } from "./db.server.js";
import { getStreamClient } from "./stream.server.js";
import { inngest } from "./inngest.js";

let ready;
const query = (statement) => getDb().execute(statement);
async function init() {
  ready ??= query(sql`CREATE TABLE IF NOT EXISTS sync_cleanup (
 id uuid primary key, users text[] default '{}', expires timestamptz not null,
 closing boolean default false, tasks jsonb default '{}')`).catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
}
function resources(id) {
  const client = getStreamClient();
  return {
    client,
    call: client.video.call("sync", id),
    channel: client.chat.channel("sync", id),
  };
}
function enqueue(r, job) {
  const pending = r.queue.then(job);
  r.queue = pending.catch(() =>
    console.warn("Stream operation deferred or unavailable"),
  );
  return pending;
}
export function authorize(p) {
  const r = p.room;
  return enqueue(r, async () => {
    const { client, channel, call } = resources(r.id);
    if (!p.ready) {
      await init();
      const row =
        await query(sql`INSERT INTO sync_cleanup(id,users,expires) VALUES(${r.id},ARRAY[${p.id}::text],now()+interval '5 minutes')
 ON CONFLICT(id) DO UPDATE SET users=array_append(array_remove(sync_cleanup.users,${p.id}),${p.id}),expires=excluded.expires WHERE NOT sync_cleanup.closing RETURNING id`);
      if (!row.rows.length) throw Error();
      r.tracked = true;
      await client.upsertUsers([{ id: p.id, name: p.name }]);
      if (!p.chat)
        try {
          if (!r.channel) {
            await channel.getOrCreate({
              data: { created_by_id: p.id, members: [{ user_id: p.id }] },
            });
            r.channel = true;
          } else await channel.update({ add_members: [{ user_id: p.id }] });
          p.chat = true;
        } catch {
          console.warn("Chat membership unavailable");
        }
      if (!p.video)
        try {
          const members = [{ user_id: p.id }];
          if (!r.call) {
            await call.getOrCreate({
              data: {
                created_by_id: p.id,
                members,
                settings_override: {
                  recording: { mode: "disabled" },
                  transcription: {
                    mode: "disabled",
                    closed_caption_mode: "disabled",
                  },
                  audio: { default_device: "speaker", mic_default_on: false },
                  video: { camera_default_on: false },
                },
              },
            });
            r.call = true;
          } else await call.updateCallMembers({ update_members: members });
          p.video = true;
        } catch {
          console.warn("Video membership unavailable");
        }
      if (!p.chat && !p.video) throw Error();
      p.ready = p.chat && p.video;
    }
    return {
      chat: !!p.chat,
      video: !!p.video,
      key: process.env.STREAM_API_KEY,
      id: r.id,
      user: { id: p.id, name: p.name },
      token: client.generateUserToken({
        user_id: p.id,
        validity_in_seconds: 300,
        call_cids: ["sync:" + r.id],
      }),
    };
  });
}
export function release(p) {
  const r = p.room;
  enqueue(r, async () => {
    if (!r.tracked) return;
    const { channel, call } = resources(r.id);
    await Promise.allSettled([
      channel.update({ remove_members: [p.id] }),
      call.updateCallMembers({ remove_members: [p.id] }),
      call.kickUser({ user_id: p.id }),
    ]);
  });
}
export async function heartbeat(rooms) {
  try {
    for (const r of rooms)
      if (r.tracked && !r.closed)
        await query(
          sql`UPDATE sync_cleanup SET expires=now()+interval '5 minutes' WHERE id=${r.id} AND NOT closing`,
        );
  } catch {
    console.warn("Room lease renewal failed");
  }
}
export function close(r) {
  enqueue(r, async () => {
    if (!r.tracked) return;
    await query(
      sql`UPDATE sync_cleanup SET closing=true,expires=now() WHERE id=${r.id}`,
    );
    await sweep();
  });
}
export async function sweep() {
  if (!process.env.DATABASE_URL) return;
  await init();
  const { rows } =
    await query(sql`UPDATE sync_cleanup SET closing=true,expires=now()+interval '2 minutes'
 WHERE id IN (SELECT id FROM sync_cleanup WHERE expires<=now() LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *`);
  for (const row of rows) await cleanup(row);
}
function failed(result) {
  if (!result || typeof result !== "object") return false;
  if (result.error || ["failed", "error"].includes(result.status)) return true;
  return Object.values(result).some(failed);
}

export async function cleanup(
  { id, users, tasks },
  { client, call } = resources(id),
  persist = query,
) {
  const actions = {
    chat: () =>
      client.chat.deleteChannels({ cids: ["sync:" + id], hard_delete: true }),
    video: () => call.delete({ hard: true }),
    users: () =>
      client.deleteUsers({
        user_ids: users.slice(0, 100),
        user: "hard",
        messages: "hard",
        conversations: "hard",
        files: true,
      }),
  };
  for (const name of Object.keys(actions)) {
    if (tasks[name] === true) continue;
    if (name === "users" && (tasks.chat !== true || tasks.video !== true))
      break;
    try {
      if (tasks[name]) {
        const task = await client.getTask({ id: tasks[name] });
        if (task.status === "completed" && !task.error && !failed(task.result))
          tasks[name] = true;
        else if (
          task.error ||
          ["completed", "failed", "error"].includes(task.status)
        )
          delete tasks[name];
      } else {
        const response = await actions[name]();
        if (!failed(response.result)) tasks[name] = response.task_id || true;
      }
    } catch (error) {
      if (error.metadata?.responseCode === 404 && tasks[name])
        delete tasks[name];
      else if (
        error.metadata?.responseCode === 404 &&
        !tasks[name] &&
        name !== "users"
      )
        tasks[name] = true;
      else console.warn("Cleanup will retry", name);
    }
    if (name === "users" && tasks.users === true && users.length > 100) {
      users = users.slice(100);
      delete tasks.users;
    }
    await persist(
      sql`UPDATE sync_cleanup SET tasks=${JSON.stringify(tasks)}::jsonb,users=ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(users)}::jsonb)) WHERE id=${id}`,
    );
  }
  if (tasks.users === true)
    await persist(sql`DELETE FROM sync_cleanup WHERE id=${id}`);
  else
    await persist(
      sql`UPDATE sync_cleanup SET expires=now()+interval '15 seconds' WHERE id=${id}`,
    );
}
export const recover = inngest.createFunction(
  { id: "room-cleanup", triggers: [{ cron: "* * * * *" }] },
  async () => {
    await sweep();
  },
);
