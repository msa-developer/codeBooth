# CodeBooth

Use Node 22.12 or newer. Copy `.env.example` to `.env.local` and set both database URLs for a Neon development branch.

```sh
npm ci
npm run db:migrate
npm run dev
```

Open http://localhost:5001. Anyone who knows the room ID can look up its name and join, so treat the ID as an invitation. One person edits at a time. Anyone can select **Take control** immediately. Everyone can run the shared code with Ctrl/Command + Enter.

Everyone joins with their microphone and camera off and can turn either on independently. Viewers follow the current editor’s cursor, selection and scroll position. Scroll manually to pause, then select **Resume following** to catch up. Pinning a video only changes your own view.

## Configuration

- Set `DATABASE_URL` to the pooled Neon endpoint. Set `DATABASE_URL_UNPOOLED` to the direct endpoint for the same database. Drizzle migrations and the WebSocket notification listener use the direct connection.
- Configure [Vercel Sandbox](#code-execution) for shared code execution.
- For Chat and Video, set `STREAM_API_KEY` and `STREAM_API_SECRET` for a dedicated Stream app. Create a Chat channel type and a Video call type named `sync`. The app provisions memberships server-side and issues five-minute tokens.
- Restrict Chat read, send, reply, typing and reactions to channel members. Allow users to edit and delete only their own messages. Disable uploads, client channel creation, membership administration, direct messages and access to other channel types.
- Give the Video `call_member` role `join-call`, `read-call`, `send-audio` and `send-video`. Every participant receives this same role automatically. Disable client creation, membership changes, recording and transcription.
- Configure Inngest event and signing keys and sync `/api/inngest`. For local development use `INNGEST_DEV=1` and run `npx inngest-cli@latest dev -u http://localhost:5001/api/inngest`.

## Code execution

Use a Vercel project with [Sandbox access](https://vercel.com/docs/sandbox). Set `SANDBOX_TEAM_ID` and `SANDBOX_PROJECT_ID` in `.env.local`. Set `VERCEL_SANDBOX_TOKEN` to a dedicated project-scoped token. Alternatively, leave the token blank to use your signed-in Vercel CLI locally and Vercel’s managed OIDC identity on deployed functions. Keep all four settings server-only.

To provision a new snapshot, run the first command once. Copy the printed `SANDBOX_SNAPSHOT_ID` into `.env.local` and run the second command. Both consume Sandbox quota.

```sh
node --env-file=.env.local scripts/setup-sandbox.mjs
node --env-file=.env.local scripts/smoke-sandbox.mjs
```

Provisioning uses the Ubuntu universal image, installs OpenJDK 21 and G++, checks all four programs, removes build artifacts and creates a non-expiring snapshot. The tested snapshot used Node.js 24.24.0, Python 3.14.4, OpenJDK 21.0.13.1 and G++ 15.2.0. Rebuild periodically for security updates. Test the new ID in Preview before updating Production. Retain the prior ID for rollback, then delete unused snapshots and check usage in the Vercel dashboard.

Each run uses a fresh one-vCPU sandbox with outbound networking disabled. Submit a single file using standard libraries, without interactive input. Java needs a `Main` class with `public static void main(String[] args)`. C++ uses C++17. Limits are 100,000 source characters, 65,536 output characters, 10 seconds for compilation and 3 seconds for execution. The runner deadline is 20 seconds and the sandbox shuts down automatically after 25 seconds. Each room allows one active run, five starts per participant and ten per room in a rolling minute.

## Vercel rollout

1. Create a separate Neon preview branch. Configure both database URLs for the Vercel preview environment and run `npm run db:migrate` with that branch’s direct URL.
2. Set the Sandbox team, project and snapshot IDs in Preview. Deploy a new Preview and register its Inngest endpoint. The Next.js build copies Monaco assets and `vercel.json` enables Fluid compute for the WebSocket route.
3. Verify with two browser profiles. Create and join a room, check edits and ownership in both profiles, and run JavaScript, Python, Java, and C++ using the button and keyboard shortcut. Confirm shared output and recovery from compiler errors, runtime errors, timeouts, overload, and an offline runner. Force a disconnect and confirm recovery. Leave one profile and verify the room remains. Leave the last profile and verify the room and its members are deleted immediately. Reuse the ID and confirm the editor starts blank. Close both profiles without using **Leave** and confirm the cleanup job removes the room once leases expire.
4. After preview verification, set the same Sandbox settings in Production, apply the migration using the production branch’s direct URL, and deploy to production. Register the production Inngest endpoint.

An explicit final **Leave** commits room deletion before the response. A detected disconnect allows 30 seconds to reconnect. If the function stops before recording the disconnect, the connection lease lasts up to 25 seconds after its last renewal, followed by 30 seconds of reconnect grace. The Inngest job runs every minute to remove expired members and abandoned rooms. Stream resource deletion is asynchronous and retries through `sync_cleanup`. Neon restore history may retain earlier versions under the project’s retention settings.

Run the database integration tests with `TEST_DATABASE_URL` set to a migrated, disposable PostgreSQL database, then run `npm test`.
