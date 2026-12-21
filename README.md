# CodeBooth

Use Node 22.12 or newer. Copy `.env.example` to `.env.local` and set both database URLs for a Neon development branch.

```sh
npm ci
npm run db:migrate
npm run dev
```

Open http://localhost:5001. Anyone who knows the room ID can look up its name and join, so treat the ID as an invitation. **Take control** transfers editing rights. Everyone can run the shared code with Ctrl/Command + Enter.

## Configuration

- Set `DATABASE_URL` to the pooled Neon endpoint. Set `DATABASE_URL_UNPOOLED` to the direct endpoint for the same database. Drizzle migrations and the WebSocket notification listener use the direct connection.
- Set `RUNNER_URL` to an isolated Piston-compatible execute endpoint with JavaScript, Python, Java and C++ runtimes. The runner receives source when someone selects **Run**. Use a trusted endpoint with no retention, resource limits and network isolation.
- For Chat and Video, set `STREAM_API_KEY` and `STREAM_API_SECRET` for a dedicated Stream app. Create a Chat channel type and a Video call type named `sync`. The app provisions memberships server-side and issues five-minute tokens.
- Restrict Chat read, send, reply, typing and reactions to channel members. Allow users to edit and delete only their own messages. Disable uploads, client channel creation, membership administration, direct messages and access to other channel types.
- Restrict Video join and read to members. Grant members publication of audio, video and screen shares. Disable client creation, membership changes, recording and transcription.
- Configure Inngest event and signing keys and sync `/api/inngest`. For local development use `INNGEST_DEV=1` and run `npx inngest-cli@latest dev -u http://localhost:5001/api/inngest`.

## Vercel rollout

1. Create a separate Neon preview branch. Configure both database URLs for the Vercel preview environment and run `npm run db:migrate` with that branch’s direct URL.
2. Deploy to Vercel Preview and register its Inngest endpoint. The Next.js build copies Monaco assets and `vercel.json` enables Fluid compute for the WebSocket route.
3. Verify with two browser profiles. Create and join a room, check edits and ownership in both profiles, and run code. Force a disconnect and confirm recovery. Leave one profile and verify the room remains. Leave the last profile and verify the room and its members are deleted immediately. Reuse the ID and confirm the editor starts blank. Close both profiles without using **Leave** and confirm the cleanup job removes the room once leases expire.
4. After preview verification, apply the migration using the production branch’s direct URL and deploy to production. Register the production Inngest endpoint.

An explicit final **Leave** commits room deletion before the response. A detected disconnect allows 30 seconds to reconnect. If the function stops before recording the disconnect, the connection lease lasts up to 25 seconds after its last renewal, followed by 30 seconds of reconnect grace. The Inngest job runs every minute to remove expired members and abandoned rooms. Stream resource deletion is asynchronous and retries through `sync_cleanup`. Neon restore history may retain earlier versions under the project’s retention settings.

Run the database integration tests with `TEST_DATABASE_URL` set to a migrated, disposable PostgreSQL database, then run `npm test`.
