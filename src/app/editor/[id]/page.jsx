"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { gsap, useMotion } from "@/lib/motion";
import { Spinner } from "@/components/ui/spinner";
import {
  ArrowLeft,
  Users,
  Check,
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
import { SyncMark } from "@/components/icons";
import CodingArea, { LANGUAGES } from "@/components/CodingArea";
import { ParticipantsSidebar, ParticipantsSheet } from "@/components/ParticipantsSidebar";
import { roomLoadingMessage } from "@/services/roomStatus";
import { useRoom } from "@/services/useRoom";
const roomViewport = "(min-width: 50.0625rem)";
const frame =
  "flex h-dvh flex-col overflow-hidden bg-background text-sm leading-normal text-foreground";
const bar =
  "flex h-13.5 shrink-0 items-center justify-between gap-0.75 border-b px-1.75 font-semibold room:gap-2.5 room:px-3.5";
const chrome =
  "flex shrink-0 items-center gap-1 bg-background p-1.5 room:gap-2.5 room:px-4.5 room:py-2.5";
const copyIcon = "col-start-1 row-start-1";
const Communication = dynamic(() => import("@/components/Communication"), {
  ssr: false,
});
function notify(description) {
  toast(description, { duration: 2600, position: "top-center" });
}

export default function Workspace() {
  const id = decodeURIComponent(useParams().id);
  const {
    state: s,
    viewRef,
    error,
    online,
    edit,
    run: runCode,
    leave,
    send,
    token,
    creating,
  } = useRoom(id, notify);
  const [chat, show] = useState(false),
    [closingChat, setClosingChat] = useState(false),
    [unread, count] = useState(0),
    [emoji, pick] = useState(false),
    [height, resize] = useState(155);
  const [leaving, setLeaving] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [desktopTiles, setDesktopTiles] = useState(null);
  const [mobileTiles, setMobileTiles] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [runPending, setRunPending] = useState(false);
  const chatToggle = useRef(null);
  const chatClose = useRef(null);

  // Load Monaco while the room snapshot is still arriving, not after it.
  useEffect(() => {
    import("@monaco-editor/react").then(({ loader }) => {
      loader.config({ paths: { vs: "/monaco/vs" } });
      return loader.init();
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (chat) chatClose.current?.focus({ preventScroll: true });
    if (!closingChat) return;
    // Keep Stream visible for the fade, but resume unread counts immediately.
    const timer = setTimeout(() => setClosingChat(false), 150);
    return () => clearTimeout(timer);
  }, [chat, closingChat]);

  const participantsToggle = useRef(null);
  const copyTimer = useRef(null);
  const copyIcons = useRef(null);

  const copied = copiedId === id;

  useMotion(() => {
    if (!copyIcons.current) return;
    const [copy, check] = copyIcons.current.children;
    const incoming = copied ? check : copy;
    const outgoing = copied ? copy : check;
    const timing = { duration: 0.17, ease: "power2.out", clearProps: "opacity,transform" };
    gsap.fromTo(incoming, { opacity: 0, scale: 0.75 }, { opacity: 1, scale: 1, ...timing });
    gsap.fromTo(outgoing, { opacity: 1, scale: 1 }, { opacity: 0, scale: 0.75, ...timing });
  }, { dependencies: [copied], revertOnUpdate: true });

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  useEffect(() => {
    const viewport = matchMedia(roomViewport);
    function updateViewport({ matches }) {
      setDesktop(matches);
      if (matches) setParticipantsOpen(false);
    }
    updateViewport(viewport);
    viewport.addEventListener("change", updateViewport);
    return () => viewport.removeEventListener("change", updateViewport);
  }, []);

  async function copyRoomId() {
    try {
      await navigator.clipboard.writeText(id);
      clearTimeout(copyTimer.current);
      setCopiedId(id);
      copyTimer.current = setTimeout(() => setCopiedId(null), 1500);
      notify("Room ID copied");
    } catch {
      notify("Couldn’t copy the room ID");
    }
  }

  if (error || !s)
    return (
      <main className="relative isolate grid min-h-dvh place-items-center bg-background px-4 py-8 text-foreground">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-preview-glow bg-size-[min(100%,44rem)_28rem] bg-center bg-no-repeat opacity-50"
        />
        <Card className="w-full max-w-sm gap-0 rounded-card py-0 ring-border">
          <div className="flex flex-col items-center gap-5 px-5 pt-8 pb-7 text-center sm:px-8">
            <div aria-hidden="true" className="relative grid size-18 place-items-center">
              <div className="grid size-12 place-items-center rounded-card border border-stage-border bg-stage">
                <SyncMark className="size-6" />
              </div>
              <span className="absolute inset-0 rounded-full border border-stage-border" />
              {!error && (
                <span className="absolute inset-0 [--animate-spin:spin_2.4s_linear_infinite] motion-safe:animate-spin">
                  <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-link" />
                </span>
              )}
            </div>
            <div role="status">
              <h1 className="min-h-lh text-xl font-semibold tracking-step">
                {error ? "Couldn’t connect" : token && roomLoadingMessage(creating)}
              </h1>
              {error && (
                <p className="mt-2 text-pretty text-sm text-muted-foreground">{error}</p>
              )}
            </div>
          </div>
          <CardFooter className="flex-wrap justify-center gap-2 bg-background/40 px-4 py-4">
            {error && (
              <Button className="h-11 rounded-full px-4" onClick={() => location.reload()}>
                Try again
              </Button>
            )}
            <Button asChild variant="outline" className="h-11 rounded-full px-4">
              <Link href="/">
                <ArrowLeft aria-hidden="true" />
                Return home
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  const mine = s.owner === s.self,
    me = s.people.find((p) => p.id === s.self),
    owner = s.people.find((p) => p.id === s.owner);
  const running = runPending || s.running;
  async function run() {
    if (!online || running) return;
    setRunPending(true);
    try {
      await runCode(setSyncing);
    } catch (error) {
      notify(error.message);
    } finally {
      setSyncing(false);
      setRunPending(false);
    }
  }
  function toggleChat() {
    if (chat) chatToggle.current?.focus({ preventScroll: true });
    setClosingChat(chat && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    show(!chat);
  }
  function changeParticipants(nextOpen) {
    if (nextOpen && chat) toggleChat();
    setParticipantsOpen(nextOpen);
  }
  function restoreParticipantsFocus(event) {
    if (matchMedia(roomViewport).matches) {
      event.preventDefault();
      participantsToggle.current?.focus({ preventScroll: true });
    }
  }
  const roster = { people: s.people, self: s.self, owner: s.owner };
  return (
    <div className={frame}>
      <header className={cn(chrome, "border-b")}>
        <strong className="hidden items-center gap-1.25 border-r pr-4 text-workspace-brand leading-none font-bold tracking-[-1px] room:flex">
          <SyncMark className="size-6.5" />
          CodeBooth
        </strong>
        <b className="truncate">{sessionStorage.getItem("roomName")}</b>
        <Button
          variant="workspace"
          title="Copy ID"
          aria-label="Copy room ID"
          onClick={copyRoomId}
        >
          <span ref={copyIcons} aria-hidden="true" className="grid">
            <Copy className={cn(copyIcon, copied && "opacity-0")} />
            <Check className={cn(copyIcon, !copied && "opacity-0")} />
          </span>
          <span className="hidden room:inline">Copy ID</span>
        </Button>
        <small
          className={cn(
            "ml-auto text-[smaller] whitespace-nowrap text-muted-foreground",
            online &&
              "before:mr-1.5 before:inline-block before:size-2 before:rounded-full before:bg-connected before:animate-pulse",
          )}
        >
          {online ? "Connected" : "Reconnecting…"}
        </small>
        <Button
          variant="workspace"
          className="text-call-exit"
          title="Leave room"
          disabled={leaving}
          onClick={async () => {
            setLeaving(true);
            if (await leave() === false) setLeaving(false);
          }}
        >
          <LogOut />
          <span className="hidden room:inline">Leave room</span>
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main inert={chat && !desktop} className="flex min-w-0 flex-1 flex-col">
          <div id="compact-video" className="shrink-0 room:hidden" />
          <div className={bar}>
            <Select
              value={s.language}
              onValueChange={(language) => edit(s.code, language)}
              disabled={!mine || !online || leaving}
            >
              <SelectTrigger
                aria-label="Language"
                className="h-9! w-36 border-transparent bg-secondary font-medium text-workspace shadow-none focus-visible:ring-0 dark:bg-secondary"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start" sideOffset={6}>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="lg"
              className="rounded-md px-4 aria-busy:opacity-100"
              aria-label="Run"
              title="Run (Ctrl/⌘ + Enter)"
              aria-busy={running}
              disabled={!online || !s.code.trim() || running}
              onClick={run}
            >
              {running ? (
                <Spinner className="size-4" />
              ) : (
                <>
                  <Play aria-hidden="true" className="fill-current" />
                  Run
                  <span aria-hidden="true" className="hidden font-mono text-[11px] opacity-60 lg:inline">⌘↵</span>
                </>
              )}
            </Button>
          </div>
          <section className="relative min-h-0 flex-1 overflow-hidden [&_.monaco-editor_.overflow-guard:focus-within]:outline-2 [&_.monaco-editor_.overflow-guard:focus-within]:-outline-offset-2 [&_.monaco-editor_.overflow-guard:focus-within]:outline-ring">
            <CodingArea
              state={s}
              viewRef={viewRef}
              send={send}
              online={online}
              canEdit={mine && online && !leaving}
              edit={edit}
              run={run}
            />
          </section>
          <div className="flex min-h-11 items-center gap-2.5 border-t bg-background px-4 py-1.5 text-workspace [&_svg]:shrink-0 [&_svg]:text-link">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-secondary [&_svg]:size-3.5">
              <CodeXml />
            </span>
            {mine
              ? "You have control"
              : <><b className="font-semibold text-foreground">{owner.name}</b>{s.typing ? " is typing…" : " is editing"}</>}
            {!mine && (
              <Button
                variant="workspace"
                className="ml-auto h-7.5 text-link"
                disabled={!online}
                onClick={() => send("take")}
              >
                Take control
              </Button>
            )}
          </div>
          <Separator
            decorative={false}
            className="cursor-ns-resize touch-none hover:bg-link data-[orientation=horizontal]:h-1"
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
          <Card
            className="block h-(--output-height) max-h-[40%] shrink-0 overflow-auto rounded-none border-0 bg-card px-4.5 py-3 text-inherit shadow-none ring-0"
            style={{ "--output-height": `${height}px` }}
          >
            <b className="flex items-center gap-2.5 [&_svg]:size-4.25 [&_svg]:shrink-0">
              <Terminal />
              Output
              <span className="ml-auto font-mono text-[11px] font-normal tracking-wide text-muted-foreground uppercase">
                {syncing ? "Syncing" : running ? "Running" : s.output ? "Done" : "Idle"}
              </span>
            </b>
            <pre role="status" className={cn("mt-2.5 font-mono text-workspace leading-[1.65] wrap-anywhere whitespace-pre-wrap", !syncing && !s.output && "text-muted-foreground")}>
              {syncing ? "Synchronizing code…" : s.output || "Run code to see output here."}
            </pre>
          </Card>
        </main>
        {!chat && (
          <ParticipantsSidebar
            {...roster}
            collapsed={collapsed}
            toggle={() => setCollapsed(!collapsed)}
            toggleRef={participantsToggle}
            tilesRef={setDesktopTiles}
          />
        )}
        <aside
          id="editor-chat"
          aria-label="Chat"
          inert={!chat}
          className={cn(
            "absolute inset-y-0 right-0 z-10 w-full shrink-0 overflow-clip room:static room:z-auto",
            "motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:transition-[width,translate]",
            chat
              ? "room:w-[24%] motion-safe:duration-250"
              : "max-room:translate-x-full room:w-0 motion-safe:duration-180",
          )}
        >
          <Card className="h-full w-full gap-0 rounded-none bg-background py-0 ring-0 [--card-spacing:0px] room:border-l">
            <CardHeader className="flex h-13.5 shrink-0 items-center gap-2 rounded-none border-b px-3">
              <CardTitle role="heading" aria-level={2} className="text-sm font-semibold">
                Chat
              </CardTitle>
              <Button
                ref={chatClose}
                variant="ghost"
                size="icon-lg"
                aria-label="Close chat"
                title="Close chat"
                onClick={toggleChat}
                className="ml-auto text-muted-foreground"
              >
                <X aria-hidden="true" />
              </Button>
            </CardHeader>
            <div id="chat-video" className="shrink-0" />
            <CardContent
              id="messages"
              className={cn(
                "relative flex min-h-0 flex-1 px-0 motion-safe:transition-opacity motion-safe:duration-150 [&>p]:m-3 [&>p]:text-muted-foreground",
                !chat && "opacity-0",
                String.raw`
                  [&_.str-chat]:w-full
                  [&_.str-chat]:min-w-0
                  [&_.str-chat\_\_thread]:absolute
                  [&_.str-chat\_\_thread]:inset-0
                  [&_.str-chat\_\_thread]:z-4
                  [&_.str-chat]:[--str-chat\_\_background-core-app:var(--background)]!
                  [&_.str-chat]:[--str-chat\_\_chat-bg-incoming:var(--secondary)]!
                  [&_.str-chat]:[--str-chat\_\_chat-bg-outgoing:color-mix(in_srgb,var(--link)_22%,var(--background))]!
                  [&_.str-chat]:[--str-chat\_\_border-core-default:var(--border)]!
                  [&_.str-chat\_\_message-bubble]:rounded-xl!
                  [&_.str-chat\_\_message-bubble]:text-foreground!
                  [&_.str-chat\_\_message-text]:text-sm!
                  [&_.str-chat\_\_message-composer-container]:bg-background!
                  [&_.str-chat\_\_message-composer-container]:p-3!
                  [&_.str-chat\_\_message-composer-compose-area]:rounded-xl!
                  [&_.str-chat\_\_message-composer-compose-area]:bg-card!
                  [&_.str-chat\_\_message-composer-compose-area:focus-within]:border-link!
                `,
              )}
            />
          </Card>
        </aside>
      </div>
      <footer
        className={cn(
          chrome,
          "relative min-h-13.5 justify-center bg-transparent room:min-h-16.25 [&_[data-slot=button]]:size-11 [&_[data-slot=button]]:rounded-full [&_[data-slot=button]]:px-0 max-room:[&_[data-slot=button]]:size-room-control [&_[data-slot=button]>span]:sr-only",
        )}
      >
        <div className="flex max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-full border bg-card px-2 py-1.5 shadow-panel [scrollbar-width:none] room:gap-2">
        <Sheet open={participantsOpen} onOpenChange={changeParticipants}>
          <SheetTrigger asChild>
            <Button
              variant="workspace"
              title="Participants"
              aria-label={`Participants (${s.people.length})`}
              className="room:hidden"
            >
              <Users aria-hidden="true" />
              <span>{s.people.length}</span>
            </Button>
          </SheetTrigger>
          <ParticipantsSheet
            {...roster}
            onCloseAutoFocus={restoreParticipantsFocus}
            tilesRef={setMobileTiles}
          />
        </Sheet>
        <div id="media" className="flex items-center gap-1 room:gap-2.5" />
        <Button
          variant="workspace"
          title="Raise or lower hand"
          aria-label="Raise or lower hand"
          aria-pressed={!!me.hand}
          onClick={() => send("hand")}
        >
          <Hand />
          <span>Hand</span>
        </Button>
        <Popover open={emoji} onOpenChange={pick}>
          <PopoverTrigger asChild>
            <Button variant="workspace" title="React" aria-label="React">
              <Smile />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="top" align="center" sideOffset={10} className="w-auto bg-card p-2 shadow-panel duration-150">
            <div className="flex flex-row gap-1">
              {["👍", "🎉", "❤️", "😂"].map((e) => (
                <Button
                  variant="workspace"
                  key={e}
                  aria-label={`React with ${e}`}
                  onClick={() => {
                    send("emoji", { emoji: e });
                    pick(false);
                  }}
                >
                  {e}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <Button
          variant="workspace"
          title="Chat"
          aria-label="Chat"
          ref={chatToggle}
          aria-expanded={chat}
          aria-controls="editor-chat"
          onClick={toggleChat}
        >
          <MessageSquare />
          <span>Chat</span>
          {unread || ""}
        </Button>
        </div>
      </footer>
      {!leaving && <Communication
        key={s.self}
        {...{ token, send, chat, closingChat, count, notify, s }}
        desktop={desktop}
        tilesTarget={desktop ? desktopTiles : mobileTiles}
      />}
    </div>
  );
}
