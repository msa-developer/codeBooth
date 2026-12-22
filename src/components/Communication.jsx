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
  hasScreenShare,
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
  ScreenShare,
  Settings,
  PhoneOff,
  Maximize,
  Phone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { post } from "@/services/useRoom";
import "@stream-io/video-react-sdk/dist/css/styles.css";
import "stream-chat-react/css/index.css";
const slot = (id, children) =>
  createPortal(children, document.getElementById(id));
const Empty = () => null;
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
export default function Communication(props) {
  const [auth, set] = useState(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    const request = () => post("stream/token", { token: props.token });
    request()
      .then((data) => {
        if (active)
          set({ ...data, tokenProvider: async () => (await request()).token });
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [attempt, props.token]);
  if (!auth)
    return (
      <>
        {slot(
          "media",
          auth === null ? (
            <Button
              variant="workspace"
              title="Retry call and chat"
              onClick={() => {
                set();
                retry(attempt + 1);
              }}
            >
              <PhoneOff />
              <span>Retry call</span>
            </Button>
          ) : (
            <Phone />
          ),
        )}
        {slot(
          "messages",
          <p>
            {auth === null
              ? "Chat unavailable. Retry the call to reconnect."
              : "Connecting…"}
          </p>,
        )}
      </>
    );
  return (
    <>
      <Boundary id="messages">
        {auth.chat ? (
          <Messages {...props} auth={auth} />
        ) : (
          slot("messages", <p>Chat unavailable</p>)
        )}
      </Boundary>
      <Boundary id="media">
        {auth.video ? (
          <Meeting {...props} auth={auth} />
        ) : (
          slot(
            "media",
            <Button
              variant="workspace"
              title="Retry call"
              onClick={() => retry(attempt + 1)}
            >
              <PhoneOff />
            </Button>,
          )
        )}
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
      .connectUser(auth.user, auth.tokenProvider)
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
      <p>{channel === null ? "Chat unavailable" : "Connecting…"}</p>
    ),
  );
}
function Meeting({ auth, notify, ...props }) {
  const [joined, join] = useState(true),
    [session, set] = useState();
  useEffect(() => {
    if (!joined) return;
    let active = true;
    const client = new StreamVideoClient({
      apiKey: auth.key,
      user: auth.user,
      tokenProvider: auth.tokenProvider,
    });
    const call = client.call("sync", auth.id);
    const ready = (async () => {
      await Promise.all([call.camera.disable(), call.microphone.disable()]);
      if (!active) return;
      await call.join({ create: false });
      if (active) set({ client, call });
    })().catch(() => {
      if (active) {
        join(false);
        notify("Could not join the call. You can keep coding.");
      }
    });
    return () => {
      active = false;
      ready
        .then(() => call.leave())
        .catch(() => {})
        .finally(() => client.disconnectUser());
    };
  }, [auth, joined, notify]);
  if (!joined)
    return slot(
      "media",
      <Button variant="workspace" title="Join call" onClick={() => join(true)}>
        <Phone />
        <span>Join call</span>
      </Button>,
    );
  if (!session) return slot("media", <Phone />);
  return (
    <StreamVideo client={session.client}>
      <StreamCall call={session.call}>
        <Controls
          {...props}
          call={session.call}
          notify={notify}
          leave={() => {
            set();
            join(false);
          }}
        />
      </StreamCall>
    </StreamVideo>
  );
}
function Controls({ s, send, notify, call, leave, tilesTarget }) {
  const {
    useParticipants,
    useCameraState,
    useMicrophoneState,
    useScreenShareState,
    useSpeakerState,
    useCallCallingState,
  } = useCallStateHooks();
  const all = useParticipants(),
    cam = useCameraState(),
    mic = useMicrophoneState(),
    share = useScreenShareState(),
    speaker = useSpeakerState(),
    status = useCallCallingState();
  const [settings, toggle] = useState(false);
  const [presentation, setPresentation] = useState({
    id: s.presenter,
    watch: true,
  });
  if (presentation.id !== s.presenter) {
    setPresentation({ id: s.presenter, watch: true });
  }
  const { watch } = presentation;
  const mine = s.presenter === s.self,
    screen = all.find((p) => p.userId === s.presenter && hasScreenShare(p));
  const attempt = (fn) =>
    Promise.resolve()
      .then(fn)
      .catch(() =>
        notify("Device unavailable. Check permissions and try again."),
      );
  const stopSharing = useEffectEvent(() => send("stop"));
  useEffect(() => {
    if (!mine) return;
    let active = true;
    call.screenShare.enable().catch(() => {
      if (active) {
        stopSharing();
        notify("Screen sharing cancelled or unavailable.");
      }
    });
    return () => {
      active = false;
      call.screenShare.disable().catch(() => {});
    };
  }, [call.screenShare, mine, notify]);
  useEffect(() => {
    if (share.isEnabled) return () => stopSharing();
  }, [share.isEnabled]);
  return (
    <>
      <ParticipantsAudio
        participants={all.filter((p) => !p.isLocalParticipant)}
      />
      {tilesTarget && createPortal(
        <>
          {status !== "joined" && <p>{status}</p>}
          {all.map((p) => (
            <Card
              key={p.sessionId}
              className={cn(
                "m-3 block gap-0 overflow-hidden rounded-room-tile border-2 border-transparent bg-secondary p-0 text-inherit shadow-none ring-0",
                p.isSpeaking && "border-link",
              )}
            >
              {hasVideo(p) && <ParticipantView participant={p} muteAudio />}
              <b className="flex items-center gap-2.5 p-2 [&_svg]:size-4.25 [&_svg]:shrink-0">
                {hasAudio(p) ? <Mic /> : <MicOff />}
                {hasVideo(p) ? <Video /> : <VideoOff />}
                {p.name}
              </b>
            </Card>
          ))}
        </>,
        tilesTarget,
      )}
      {slot(
        "media",
        <>
          <Button
            variant="workspace"
            title="Microphone"
            aria-pressed={mic.isEnabled}
            onClick={() => attempt(() => call.microphone.toggle())}
          >
            {mic.isEnabled ? <Mic /> : <MicOff />}
            <span>Mic</span>
          </Button>
          <Button
            variant="workspace"
            title="Camera"
            aria-pressed={cam.isEnabled}
            onClick={() => attempt(() => call.camera.toggle())}
          >
            {cam.isEnabled ? <Video /> : <VideoOff />}
            <span>Camera</span>
          </Button>
          {navigator.mediaDevices?.getDisplayMedia && (
            <Button
              variant="workspace"
              title={mine ? "Stop sharing" : "Share screen"}
              disabled={!!s.presenter && !mine}
              aria-pressed={mine}
              onClick={() => send(mine ? "stop" : "share")}
            >
              <ScreenShare />
              <span>{mine ? "Stop" : "Share"}</span>
            </Button>
          )}
          <Button
            variant="workspace"
            title="Devices"
            onClick={() => toggle(!settings)}
          >
            <Settings />
          </Button>
          {settings && (
            <Card className="absolute bottom-full z-10 block rounded-xl border bg-card p-3.5 shadow-panel ring-0 max-room:left-[10%]">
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
                  <NativeSelect
                    className="[&>select]:h-9 [&>select]:border-0 [&>select]:bg-secondary [&>select]:text-workspace [&>select]:font-medium"
                    disabled={!state.devices.length}
                    value={state.selectedDevice || ""}
                    onChange={(e) => {
                      const id = e.target.value;
                      attempt(() => manager.select(id));
                    }}
                  >
                    <NativeSelectOption value="" disabled>
                      Default
                    </NativeSelectOption>
                    {state.devices.map((d, i) => (
                      <NativeSelectOption key={i} value={d.deviceId}>
                        {d.label || label + " " + (i + 1)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Label>
              ))}
            </Card>
          )}
          <Button
            variant="workspace"
            title="Leave call"
            className="text-call-exit"
            onClick={() => {
              if (mine) send("stop");
              leave();
            }}
          >
            <PhoneOff />
          </Button>
        </>,
      )}
      {screen &&
        slot(
          "switcher",
          <Button
            variant="workspace"
            className="max-room:px-1.5"
            onClick={() => setPresentation({ ...presentation, watch: !watch })}
          >
            {watch ? "Show code" : "Watch " + screen.name}
          </Button>,
        )}
      {screen &&
        watch &&
        slot(
          "presentation",
          <div className="absolute inset-0 z-5 bg-black [&_video]:object-contain!">
            <ParticipantView
              participant={screen}
              trackType="screenShareTrack"
              muteAudio
            />
            <Button
              variant="workspace"
              className="absolute top-2.5 right-2.5"
              onClick={(e) => e.currentTarget.parentNode.requestFullscreen()}
            >
              {screen.name} is presenting <Maximize />
            </Button>
          </div>,
        )}
    </>
  );
}
