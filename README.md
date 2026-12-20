# Sync

Run one Node server per deployment. It serves Next.js, the room HTTP endpoints and the native WebSocket at `/collaboration`. Use Node 22.12 or newer.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:5001. Share the room ID and name. Anyone who knows the ID can look up its name and join. Treat the generated ID as an invitation. Each browser session gets its own identity. **Take control** transfers editing rights immediately. Everyone can run the shared code with Ctrl/Command + Enter.

## Configuration

Copy `.env.example` to `.env.local`. Coding and presence work without cloud credentials.

- Set `RUNNER_URL` to an isolated Piston-compatible execute endpoint with JavaScript, Python, Java and C++ runtimes. The runner receives source on Run. Use a trusted endpoint with no retention, resource limits and network isolation. For local testing on a machine with no secrets, `TRUSTED_LOCAL_RUN=1` enables unsandboxed execution bound to loopback. Never expose that mode to other users.
- Use a dedicated Stream app with authentication and permission checks enabled. Set the server's `STREAM_API_KEY` and `STREAM_API_SECRET`. Create both a Chat channel type and Video call type named `sync`. Configure these before enabling tokens. The app uses server-side membership and five-minute tokens.
- Start the Chat type from messaging. Restrict read, send, reply, typing and reactions to channel members. Allow users to edit and delete only their own messages. Enable mentions and replies. Disable uploads, channel creation, joining without membership and membership administration for clients. Disable client access to other channel types and direct messages.
- Restrict Video join and read to members. Grant members publication of audio, video and screen shares. Disable client creation, membership changes, recording and transcription. Confirm a nonmember cannot read or join either resource.
- Set `DATABASE_URL` to Neon with permission to create and update `sync_cleanup`. The table holds instance and user IDs, expiry, cleanup state and deletion task IDs. Stream provisioning requires this durable record. Source, output and display names stay out of Neon.
- Set Inngest event and signing keys in production and sync `/api/inngest`. For local development use `INNGEST_DEV=1` and start the development server with `npx inngest-cli@latest dev -u http://localhost:5001/api/inngest`.

## Deployment and recovery

Run `npm run build` and `npm start`, or use the Render Docker blueprint with a single instance and HTTPS. Forward WebSocket upgrades and preserve the Host header. The custom server is required. Restarting loses live code and output.

An explicit final exit clears the room immediately. Unexpected disconnects have a 30-second grace period after detection. Each new room uses a fresh internal UUID. Provider deletion is asynchronous. The app starts hard deletion at closure and Inngest checks outstanding tasks every minute, including rooms whose five-minute lease expired after server loss. Keep the job registered and monitor overdue cleanup rows. Do not remove records manually while provider work is outstanding.

Before rollout, use three separate browser profiles to verify competing takeovers, shared output, media permissions, screen handoff, threaded chat, reconnect and final exit. Check that provider deletion tasks complete and the corresponding Neon row disappears.
