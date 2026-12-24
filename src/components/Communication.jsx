import { Component, useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import {
  StreamVideo,
  StreamVideoClient,
  StreamCall,
  useCallStateHooks,
  ParticipantView,
  ParticipantsAudio,
  hasAudio,
  hasVideo,
} from "@stream-io/video-react-sdk";
import { StreamChat } from "stream-chat";
import {
  Chat,
  Channel,
  MessageList,
  MessageComposer,
  Thread,
  ThreadHeader,
  WithComponents,
  WorkspaceNavigationProvider,
  defaultWorkspaceNavigation,
} from "stream-chat-react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  CodeXml,
  Hand,
  Ellipsis,
  Pin,
  PinOff,
} from "lucide-react";
import { RoomMembers } from "@/components/ParticipantsSidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { post } from "@/services/useRoom";
import "@stream-io/video-react-sdk/dist/css/styles.css";
import "stream-chat-react/css/index.css";
const slot = (id, children) =>
  createPortal(children, document.getElementById(id));
const Empty = () => null;
const ChatSkeleton = () => (
  <div aria-busy="true" className="flex min-h-0 flex-1 flex-col px-3.5 py-3">
    <span role="status" className="sr-only">Connecting to chat…</span>
    <div aria-hidden="true" className="space-y-3.5">
      <div className="space-y-1.5">
        <div className="h-2.5 w-14 animate-pulse rounded-full bg-secondary motion-reduce:animate-none" />
        <div className="h-9 w-3/5 animate-pulse rounded-xl rounded-bl-sm bg-secondary motion-reduce:animate-none" />
      </div>
      <div className="ml-auto h-11 w-1/2 animate-pulse rounded-xl rounded-br-sm bg-secondary motion-reduce:animate-none" />
      <div className="space-y-1.5">
        <div className="h-2.5 w-20 animate-pulse rounded-full bg-secondary motion-reduce:animate-none" />
        <div className="h-14 w-4/5 animate-pulse rounded-xl rounded-bl-sm bg-secondary motion-reduce:animate-none" />
      </div>
      <div className="ml-auto h-8 w-2/5 animate-pulse rounded-xl rounded-br-sm bg-secondary motion-reduce:animate-none" />
    </div>
    <div aria-hidden="true" className="mt-auto flex items-center gap-2 pt-3">
      <div className="h-10 flex-1 animate-pulse rounded-xl bg-secondary motion-reduce:animate-none" />
      <div className="size-10 shrink-0 animate-pulse rounded-full bg-secondary motion-reduce:animate-none" />
    </div>
  </div>
);
class Boundary extends Component {
  state = {};
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? slot(this.props.id, "Unavailable")
      : this.props.children;
  }
}
async function requestAccess(token, signal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const data = await post("stream/token", { token });
      if ((data.chat && data.video) || attempt === 3) return data;
    } catch (error) {
      if (attempt === 3 || (error.status < 500 && ![408, 429].includes(error.status)))
        throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
  }
}

// Disabled mic/camera placeholders while media connects, so the footer
// dock keeps its shape instead of showing raw status text.
const MediaPlaceholder = ({ label }) => (
  <>
    <span role="status" className="sr-only">{label}</span>
    <Button variant="workspace" disabled title="Microphone" aria-label="Microphone"><MicOff /><span>Mic</span></Button>
    <Button variant="workspace" disabled title="Camera" aria-label="Camera"><VideoOff /><span>Camera</span></Button>
  </>
);

export default function Communication(props) {
  const [auth, set] = useState();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const request = () => requestAccess(props.token, signal);
    request().then((data) => {
      // Each SDK consumes the same initial token and refreshes independently.
      const provider = () => {
        let initial = true;
        return async () => {
          if (!initial) return (await request()).token;
          initial = false;
          return data.token;
        };
      };
      if (!signal.aborted) set({ ...data, provider });
    }).catch(() => {
      if (!signal.aborted) set(null);
    });
    return () => controller.abort();
  }, [props.token]);
  if (!auth) return (
    <>
      {slot("media", <MediaPlaceholder label={auth === null ? "Media offline" : "Connecting to media…"} />)}
      {slot("messages", auth === null ? <p>Chat unavailable</p> : <ChatSkeleton />)}
    </>
  );
  return (
    <>
      <Boundary id="messages">
        {auth.chat ? <Messages {...props} auth={auth} /> : slot("messages", <p>Chat unavailable</p>)}
      </Boundary>
      <Boundary id="media">
        {auth.video ? <Meeting {...props} auth={auth} /> : slot("media", <MediaPlaceholder label="Media offline" />)}
      </Boundary>
    </>
  );
}
function Messages({ auth, chat, closingChat, count, notify }) {
  const [channel, set] = useState();
  const [thread, selectThread] = useState();
  useEffect(() => thread?.activate(), [thread]);
  const navigation = {
    ...defaultWorkspaceNavigation,
    openThread: (target) =>
      selectThread(
        target.message
          ? channel
              .getClient()
              .threads.ensure({ channel, parentMessage: target.message })
          : target,
      ),
    closeThread: () => selectThread(),
    goBack: () => selectThread(),
    canGoBack: () => !!thread,
    isThreadActive: (id) => thread?.id === id,
    isThreadDismissable: () => !!thread,
    isChannelActive: () => !thread,
    openThreads: thread ? [thread] : [],
  };

  const announceMessage = useEffectEvent((event) => {
    if (!chat && event.user?.id !== auth.user.id) {
      count((value) => value + 1);
      notify("New message from " + event.user?.name);
    }
  });
  useEffect(() => {
    let active = true;
    const client = new StreamChat(auth.key);
    const ready = client
      .connectUser(auth.user, auth.provider())
      .then(async () => {
        if (!active) return;
        const room = client.channel("sync", auth.id);
        await room.watch();
        if (!active) return;
        room.on("message.new", (e) => {
          if (active) announceMessage(e);
        });
        set(room);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
      ready.finally(() => client.disconnectUser());
    };
  }, [auth]);
  useEffect(() => {
    if (chat && channel) {
      count(0);
      channel.markRead().catch(() => {});
    }
  }, [chat, channel, count]);
  return slot(
    "messages",
    channel && (chat || closingChat) ? (
      <Chat client={channel.getClient()} theme="str-chat__theme-dark">
        <WorkspaceNavigationProvider value={navigation}>
          <WithComponents
            overrides={{
              AttachmentSelector: Empty,
              StartRecordingAudioButton: Empty,
            }}
          >
            <Channel channel={channel}>
              {thread ? (
                <Thread thread={thread}>
                  <ThreadHeader />
                  <MessageList />
                  <MessageComposer />
                </Thread>
              ) : (
                <>
                  <MessageList />
                  <MessageComposer />
                </>
              )}
            </Channel>
          </WithComponents>
        </WorkspaceNavigationProvider>
      </Chat>
    ) : (
      channel === null ? <p>Chat unavailable</p> : <ChatSkeleton />
    ),
  );
}
function Meeting({ auth, notify, ...props }) {
  const [session, set] = useState();
  useEffect(() => {
    let active = true;
    const client = StreamVideoClient.getOrCreateInstance({
      apiKey: auth.key,
      user: auth.user,
      tokenProvider: auth.provider(),
    });
    const call = client.call("sync", auth.id);
    const ready = (async () => {
      await Promise.all([call.camera.disable(), call.microphone.disable()]);
      if (!active) return;
      await call.join({ create: false });
      if (active) set({ client, call });
    })().catch(() => {
      if (active) {
        set(null);
        notify("Media unavailable. You can keep coding.");
      }
    });
    return () => {
      active = false;
      void Promise.allSettled([call.microphone.disable(), call.camera.disable()]);
      ready
        .then(() => call.leave())
        .catch(() => {})
        .finally(() => client.disconnectUser());
    };
  }, [auth, notify]);
  if (!session) return slot("media", <MediaPlaceholder label={session === null ? "Media offline" : "Connecting to media…"} />);
  return (
    <StreamVideo client={session.client}>
      <StreamCall call={session.call}>
        <Controls {...props} call={session.call} notify={notify} />
      </StreamCall>
    </StreamVideo>
  );
}

function Controls({ s, notify, call, tilesTarget, desktop, chat }) {
  const {
    useParticipants,
    useCameraState,
    useMicrophoneState,
    useSpeakerState,
    useCallCallingState,
  } = useCallStateHooks();
  const all = useParticipants(),
    cam = useCameraState(),
    mic = useMicrophoneState(),
    speaker = useSpeakerState(),
    status = useCallCallingState();
  const [pin, setPin] = useState(null);
  const participants = new Map(all.map(p => [p.userId, p]));
  const pinned = participants.get(pin) || participants.get(s.owner);
  const remaining = s.people.filter(p => !participants.has(p.id));
  const raised = new Set(s.people.filter(p => p.hand).map(p => p.id));
  const tile = (p, variant = "grid") => (
    <Card
      key={p.sessionId}
      className={cn(
        "relative grid place-items-center gap-0 overflow-hidden rounded-lg border-2 border-transparent bg-secondary p-0 ring-0 [&_video]:object-cover!",
        variant === "slot" && "h-[min(16dvh,8rem)]",
        variant === "featured" && (hasVideo(p) ? "col-span-2 aspect-video" : "col-span-2 h-28"),
        variant === "grid" && "aspect-[4/3]",
        p.isSpeaking && "border-link",
      )}
    >
      {hasVideo(p) ? (
        <div className="absolute inset-0"><ParticipantView participant={p} muteAudio /></div>
      ) : (
        <Avatar size={variant === "grid" ? "default" : "lg"}><AvatarFallback>{p.name?.charAt(0).toUpperCase()}</AvatarFallback></Avatar>
      )}
      <span className="absolute bottom-1 left-1 flex max-w-[82%] items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-xs text-white [&_svg]:size-3.5 [&_svg]:shrink-0">
        {raised.has(p.userId) && <Hand aria-label="Hand raised" className="text-link" />}
        {p.userId === s.owner && <CodeXml aria-label="Has editing control" />}
        {hasAudio(p) ? <Mic /> : <MicOff />}
        <span className="truncate">{p.name}{p.isLocalParticipant && " (you)"}</span>
      </span>
      <Button
        variant="workspace"
        size="icon-sm"
        className="absolute top-1 right-1 size-6 rounded-full opacity-60 hover:opacity-100"
        title={pin === p.userId ? "Follow current editor" : "Pin " + p.name}
        aria-pressed={pin === p.userId}
        onClick={() => setPin(pin === p.userId ? null : p.userId)}
      >
        {pin === p.userId ? <PinOff /> : <Pin />}
      </Button>
    </Card>
  );
  const attempt = (fn) =>
    Promise.resolve()
      .then(fn)
      .catch(() =>
        notify("Device unavailable. Check permissions and try again."),
      );
  return (
    <>
      <ParticipantsAudio participants={all.filter((p) => !p.isLocalParticipant)} />
      {chat && pinned && slot("chat-video", tile(pinned, "slot"))}
      {!desktop && !chat && pinned && slot("compact-video", tile(pinned, "slot"))}
      {tilesTarget && createPortal(
        <>
          <div className="grid grid-cols-2 gap-2 px-3 py-2.5">
            {pinned && tile(pinned, "featured")}
            {all.filter(p => p !== pinned)
              .sort((a, b) => Number(raised.has(b.userId)) - Number(raised.has(a.userId)))
              .map(p => tile(p))}
          </div>
          {remaining.length > 0 && (
            <RoomMembers people={remaining} self={s.self} owner={s.owner} />
          )}
        </>,
        tilesTarget,
      )}
      {slot(
        "media",
        <>
          {status !== "joined" && <span role="status" className="sr-only">{status}</span>}
          <Button
            variant="workspace"
            disabled={status !== "joined"}
            title="Microphone"
            aria-pressed={mic.isEnabled}
            onClick={() => attempt(() => call.microphone.toggle())}
          >
            {mic.isEnabled ? <Mic /> : <MicOff />}
            <span>Mic</span>
          </Button>
          <Button
            variant="workspace"
            disabled={status !== "joined"}
            title="Camera"
            aria-pressed={cam.isEnabled}
            onClick={() => attempt(() => call.camera.toggle())}
          >
            {cam.isEnabled ? <Video /> : <VideoOff />}
            <span>Camera</span>
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="workspace" title="More" aria-label="More settings">
                <Ellipsis />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="center" sideOffset={10} className="w-72 bg-card p-3.5 shadow-panel duration-150">
              {[
                ["Microphone", mic, call.microphone],
                ["Camera", cam, call.camera],
                ["Speaker", speaker, call.speaker],
              ].map(([label, state, manager]) => (
                <Label
                  key={label}
                  className="my-1.5 flex max-w-65 flex-col items-start gap-1.25 text-inherit leading-normal font-normal"
                >
                  {label}
                  <Select
                    disabled={!state.devices.length}
                    value={state.selectedDevice || undefined}
                    onValueChange={(id) => attempt(() => manager.select(id))}
                  >
                    <SelectTrigger aria-label={label} className="w-full border-transparent bg-secondary text-workspace shadow-none dark:bg-secondary">
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent position="popper" align="start" sideOffset={4}>
                      {state.devices.map((d, i) => (
                        <SelectItem key={i} value={d.deviceId}>
                          {d.label || label + " " + (i + 1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Label>
              ))}
            </PopoverContent>
          </Popover>
        </>,
      )}
    </>
  );
}
