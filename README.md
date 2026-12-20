# Sync

Production domain target: `sync.in`.

A simple real-time code editor where multiple people can join one room and write, run, and discuss code together — like Google Docs, but for code.

Perfect for:
- Developers doing pair programming or quick team discussions
- Students explaining code to friends in one place

## What it does

- Create a room, share the Room ID, others join with their name
- Everyone sees the same code live — every keystroke syncs instantly
- Built-in VS Code-like editor with syntax highlighting
- Run JavaScript, Python, Java, and C++ inside the editor
- Voice chat, user list, and typing indicator so you know who is there

## How to use

1. Click **Create room**, enter your name and a room name
2. Share the **Room ID** with your friends
3. Friends enter the Room ID + their name and click **Join room**
4. Code together. Output is shared with everyone in the room.

Room closes automatically when last person leaves. Nothing is saved.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5001`.

Build for production:

```bash
npm run build
npm start
```

### Inngest and Stream

With the app running, start the Inngest Dev Server in a second terminal:

```bash
npx --ignore-scripts=false inngest-cli@latest dev -u http://localhost:5001/api/inngest
```

Register background jobs in `src/app/api/inngest/route.js`. The Stream server
client in `src/services/stream.server.js` uses `STREAM_API_KEY` and
`STREAM_API_SECRET` for both Chat and Video. Inngest uses `INNGEST_EVENT_KEY`
and `INNGEST_SIGNING_KEY` in production.

Use dummy credentials for local checks. Isolate the code runner from the app
and its secrets before configuring real Stream or Inngest credentials in an
environment that runs other users' code.

### Neon PostgreSQL

Before adding real database credentials, isolate the code runner from the app
and its secrets in any environment that runs other users' code.

In your Neon project dashboard, open **Connect** and copy the connection string.
Set it as `DATABASE_URL` in `.env.local`, then restart `npm run dev`. You can
leave `DATABASE_URL` blank when running the app without a database.

## Tech stack

Next.js, React, Socket.io, Monaco Editor, Chakra UI.
