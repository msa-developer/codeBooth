"use client";
import { useParams } from "next/navigation";
import { useState, useContext } from "react";
import { useToast } from "@chakra-ui/react";
import {
  Users,
  Copy,
  LogOut,
  Play,
  MessageSquare,
  Hand,
  Smile,
  Terminal,
  X,
  CodeXml,
} from "lucide-react";
import dynamic from "next/dynamic";
import Appearance, { AppearanceContext } from "@/components/Appearance";
import { SyncMark } from "@/components/icons";
import CodingArea, { LANGUAGES } from "@/components/CodingArea";
import { useRoom, post } from "@/services/useRoom";
import "./room.css";
const Communication = dynamic(() => import("@/components/Communication"), {
  ssr: false,
});
export default function Workspace() {
  const id = decodeURIComponent(useParams().id);
  const toast = useToast(),
    notify = (description) =>
      toast({ description, duration: 2600, position: "top" });
  const {
    state: s,
    error,
    online,
    edit,
    leave,
    send,
    token,
  } = useRoom(id, notify);
  const { theme } = useContext(AppearanceContext);
  const [people, toggle] = useState(true),
    [chat, show] = useState(false),
    [mobile, view] = useState("code"),
    [unread, count] = useState(0),
    [emoji, pick] = useState(false),
    [height, resize] = useState(155);
  if (error || !s)
    return (
      <div className="waiting">
        <span role="status">{error || "Connecting to room…"}</span>
        {error && <button onClick={() => location.reload()}>Try again</button>}
        <a href="/">Return home</a>
      </div>
    );
  const mine = s.owner === s.self,
    me = s.people.find((p) => p.id === s.self),
    owner = s.people.find((p) => p.id === s.owner);
  const run = () => {
    if (online && !s.running && s.code.trim())
      post("run", { token }).catch((e) => notify(e.message));
  };
  function panel(name) {
    if (matchMedia("(max-width: 800px)").matches) {
      view(mobile === name ? "code" : name);
      show(name === "chat" && mobile !== name);
    } else if (name === "chat") show(!chat);
    else toggle(!people);
  }
  return (
    <div className={"studio mobile-" + mobile}>
      <header>
        <strong>
          <SyncMark />
          Sync
        </strong>
        <b>{sessionStorage.getItem("roomName")}</b>
        <button
          title="Copy ID"
          onClick={() =>
            navigator.clipboard
              .writeText(id)
              .then(() => notify("Room ID copied"))
          }
        >
          <Copy />
          <span>Copy ID</span>
        </button>
        <small className={online ? "live" : ""}>
          {online ? "Connected" : "Reconnecting…"}
        </small>
        <Appearance />
        <button className="exit" title="Leave room" onClick={leave}>
          <LogOut />
          <span>Leave room</span>
        </button>
      </header>
      <div className="panes">
        <aside className={"roster " + (people ? "" : "collapsed")}>
          <div className="bar">
            Participants · {s.people.length}
            <button onClick={() => panel("people")} title="Close participants">
              <X />
            </button>
          </div>
          <div id="tiles" />
          {s.people.map((p) => (
            <div className="person" key={p.id}>
              <i>{p.name[0].toUpperCase()}</i>
              <span>
                {p.name}
                {p.id === s.self ? " (you)" : ""}
              </span>
              {!p.online ? (
                "…"
              ) : p.hand ? (
                "✋"
              ) : p.id === s.owner ? (
                <CodeXml />
              ) : null}
            </div>
          ))}
        </aside>
        <main>
          <div className="bar">
            <select
              aria-label="Language"
              disabled={!mine || !online}
              value={s.language}
              onChange={(e) => edit(s.code, e.target.value)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <div id="switcher" />
            <button
              className="primary"
              disabled={!online || !s.code.trim() || s.running}
              onClick={run}
            >
              <Play />
              {s.running ? "Running…" : "Run"}
            </button>
          </div>
          <section>
            <CodingArea
              state={s}
              canEdit={mine && online}
              edit={edit}
              run={run}
            />
            <div id="presentation" />
          </section>
          <div className="owner">
            <CodeXml />
            {mine
              ? "You have control"
              : owner.name + (s.typing ? " is typing…" : " is editing")}
            {!mine && (
              <button disabled={!online} onClick={() => send("take")}>
                Take control
              </button>
            )}
          </div>
          <div
            className="divider"
            role="separator"
            aria-label="Resize output"
            onPointerDown={(e) => e.target.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.target.hasPointerCapture(e.pointerId))
                resize(
                  Math.max(
                    60,
                    e.currentTarget.parentElement.getBoundingClientRect()
                      .bottom - e.clientY,
                  ),
                );
            }}
          />
          <div className="output" style={{ height }}>
            <b>
              <Terminal />
              Output
            </b>
            <pre>{s.output || "Run code to see output here."}</pre>
          </div>
        </main>
        <aside className={"messages " + (chat ? "" : "collapsed")}>
          <div className="bar">
            Chat
            <button title="Close chat" onClick={() => panel("chat")}>
              <X />
            </button>
          </div>
          <div id="messages" />
        </aside>
      </div>
      <footer>
        <button title="Participants" onClick={() => panel("people")}>
          <Users />
          <span>{s.people.length}</span>
        </button>
        <div id="media" />
        <button
          title="Raise or lower hand"
          aria-pressed={!!me.hand}
          onClick={() => send("hand")}
        >
          <Hand />
          <span>Hand</span>
        </button>
        <button title="React" onClick={() => pick(!emoji)}>
          <Smile />
        </button>
        {emoji && (
          <div className="emojis">
            {["👍", "🎉", "❤️", "😂"].map((emoji) => (
              <button
                key={emoji}
                onClick={() => {
                  send("emoji", { emoji });
                  pick(false);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
        <button title="Chat" aria-pressed={chat} onClick={() => panel("chat")}>
          <MessageSquare />
          <span>Chat</span>
          {unread || ""}
        </button>
      </footer>
      <Communication
        key={s.self}
        {...{ token, send, chat, count, notify, theme, s }}
      />
    </div>
  );
}
