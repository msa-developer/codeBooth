import { eq, sql } from "drizzle-orm";
import { getDb } from "./db.server.js";
import { getStreamClient } from "./stream.server.js";
import { inngest } from "./inngest.js";
import { sweepRooms, withMember } from "./activeRooms.js";
import { roomMembers } from "./schema.js";

const query = (statement) => getDb().execute(statement);

function resources(id) {
  const client = getStreamClient();
  return {
    client,
    call: client.video.call("sync", id),
    channel: client.chat.channel("sync", id),
  };
}
export async function authorize(token) {
  // Commit the cleanup record before contacting Stream so interrupted requests
  // still leave enough information to delete any resources they created.
  const tracked = await withMember(token, async (tx, room, member) => {
    if (!member.online) return { status: 403 };
    await tx.execute(sql`INSERT INTO sync_cleanup(id,users,expires)
      VALUES(${room.id},ARRAY[${member.id}::text],now()+interval '5 minutes')
      ON CONFLICT(id) DO UPDATE SET users=array_append(array_remove(sync_cleanup.users,${member.id}),${member.id})`);
    return { id: member.id };
  });
  if (!tracked?.id) return tracked || { status: 401 };

  return (await withMember(token, async (tx, room, member) => {
    if (!member.online) return { status: 403 };
    const { client, channel, call } = resources(room.id);
    const user = { id: member.id, name: member.name };
    let { chat, video } = member;
    if (!chat || !video) {
      await client.upsertUsers([user]);
      const members = [{ user_id: member.id }];
      const [chatResult, videoResult] = await Promise.allSettled([
        chat || (async () => {
          await channel.getOrCreate({ data: { created_by_id: member.id, members } });
          await channel.update({ add_members: members });
        })(),
        video || (async () => {
          await call.getOrCreate({
            data: {
              created_by_id: member.id,
              members,
              settings_override: {
                recording: { mode: "disabled" },
                transcription: { mode: "disabled", closed_caption_mode: "disabled" },
                audio: { default_device: "speaker", mic_default_on: false },
                video: { camera_default_on: false },
              },
            },
          });
          await call.updateCallMembers({ update_members: members });
        })(),
      ]);
      chat = chatResult.status === "fulfilled";
      video = videoResult.status === "fulfilled";
      if (!chat && !video) throw new Error("Stream membership unavailable");
      await tx.update(roomMembers).set({ chat, video }).where(eq(roomMembers.id, member.id));
    }
    return {
      chat, video, key: process.env.STREAM_API_KEY, id: room.id, user,
      token: client.generateUserToken({
        user_id: member.id, validity_in_seconds: 300, call_cids: ["sync:" + room.id],
      }),
    };
  })) || { status: 401 };
}

export async function release(members) {
  if (!members.length || !process.env.STREAM_API_SECRET) return;
  await Promise.allSettled(members.map(async ({ id, roomId }) => {
    const tracked = await query(sql`SELECT id FROM sync_cleanup WHERE id=${roomId}
      AND ${id} = ANY(users) AND NOT closing`);
    if (!tracked.rows.length) return;
    const { channel, call } = resources(roomId);
    await Promise.allSettled([
      channel.update({ remove_members: [id] }),
      call.updateCallMembers({ remove_members: [id] }),
      call.kickUser({ user_id: id }),
    ]);
  }));
}

export async function sweep() {
  if (!process.env.DATABASE_URL) return;
  const { rows } =
    await query(sql`UPDATE sync_cleanup SET closing=true,expires=now()+interval '2 minutes'
 WHERE id IN (SELECT id FROM sync_cleanup WHERE expires<=now() AND NOT EXISTS (SELECT 1 FROM rooms WHERE rooms.id=sync_cleanup.id) LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *`);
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
  async ({ step }) => {
    await step.run("expire-room-members", async () => release(await sweepRooms()));
    await step.run("delete-stream-resources", sweep);
  },
);
