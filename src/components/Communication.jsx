import { Component, useEffect, useState, useRef } from "react";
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
  }, [attempt]);
  if (!auth)
    return (
      <>
        {slot(
          "media",
          auth === null ? (
            <button
              title="Retry call and chat"
              onClick={() => {
                set();
                retry(attempt + 1);
              }}
            >
              <PhoneOff />
              <span>Retry call</span>
            </button>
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
            <button title="Retry call" onClick={() => retry(attempt + 1)}>
              <PhoneOff />
            </button>,
          )
        )}
      </Boundary>
    </>
  );
}
function Messages({ auth, chat, count, notify, theme }) {
  const [channel, set] = useState(),
    open = useRef(chat);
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

  open.current = chat;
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
          if (!active || e.user?.id === auth.user.id) return;
          if (!open.current) {
            count((v) => v + 1);
            notify("New message from " + e.user?.name);
          }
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
  }, []);
  useEffect(() => {
    if (chat && channel) {
      count(0);
      channel.markRead().catch(() => {});
    }
  }, [chat, channel]);
  return slot(
    "messages",
    channel && chat ? (
      <Chat client={channel.getClient()} theme={"str-chat__theme-" + theme}>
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
function Meeting({ auth, ...props }) {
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
        props.notify("Could not join the call. You can keep coding.");
      }
    });
    return () => {
      active = false;
      ready
        .then(() => call.leave())
        .catch(() => {})
        .finally(() => client.disconnectUser());
    };
  }, [joined]);
  if (!joined)
    return slot(
      "media",
      <button title="Join call" onClick={() => join(true)}>
        <Phone />
        <span>Join call</span>
      </button>,
    );
  if (!session) return slot("media", <Phone />);
  return (
    <StreamVideo client={session.client}>
      <StreamCall call={session.call}>
        <Controls
          {...props}
          call={session.call}
          leave={() => {
            set();
            join(false);
          }}
        />
      </StreamCall>
    </StreamVideo>
  );
}
function Controls({ s, send, notify, call, leave }) {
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
  const [settings, toggle] = useState(false),
    [watch, view] = useState(true);
  const mine = s.presenter === s.self,
    screen = all.find((p) => p.userId === s.presenter && hasScreenShare(p));
  const attempt = (fn) =>
    Promise.resolve()
      .then(fn)
      .catch(() =>
        notify("Device unavailable. Check permissions and try again."),
      );
  useEffect(() => {
    if (!mine) return;
    let active = true;
    call.screenShare.enable().catch(() => {
      if (active) {
        send("stop");
        notify("Screen sharing cancelled or unavailable.");
      }
    });
    return () => {
      active = false;
      call.screenShare.disable().catch(() => {});
    };
  }, [mine]);
  useEffect(() => {
    if (share.isEnabled) return () => send("stop");
  }, [share.isEnabled]);
  useEffect(() => {
    view(true);
  }, [s.presenter]);
  return (
    <>
      <ParticipantsAudio
        participants={all.filter((p) => !p.isLocalParticipant)}
      />
      {slot(
        "tiles",
        <>
          {status !== "joined" && <p>{status}</p>}
          {all.map((p) => (
            <div
              key={p.sessionId}
              className={"tile " + (p.isSpeaking ? "speaking" : "")}
            >
              {hasVideo(p) && <ParticipantView participant={p} muteAudio />}
              <b>
                {hasAudio(p) ? <Mic /> : <MicOff />}
                {hasVideo(p) ? <Video /> : <VideoOff />}
                {p.name}
              </b>
            </div>
          ))}
        </>,
      )}
      {slot(
        "media",
        <>
          <button
            title="Microphone"
            aria-pressed={mic.isEnabled}
            onClick={() => attempt(() => call.microphone.toggle())}
          >
            {mic.isEnabled ? <Mic /> : <MicOff />}
            <span>Mic</span>
          </button>
          <button
            title="Camera"
            aria-pressed={cam.isEnabled}
            onClick={() => attempt(() => call.camera.toggle())}
          >
            {cam.isEnabled ? <Video /> : <VideoOff />}
            <span>Camera</span>
          </button>
          {navigator.mediaDevices?.getDisplayMedia && (
            <button
              title={mine ? "Stop sharing" : "Share screen"}
              disabled={!!s.presenter && !mine}
              aria-pressed={mine}
              onClick={() => send(mine ? "stop" : "share")}
            >
              <ScreenShare />
              <span>{mine ? "Stop" : "Share"}</span>
            </button>
          )}
          <button title="Devices" onClick={() => toggle(!settings)}>
            <Settings />
          </button>
          {settings && (
            <div className="devices">
              {[
                ["Microphone", mic, call.microphone],
                ["Camera", cam, call.camera],
                ["Speaker", speaker, call.speaker],
              ].map(([label, state, manager]) => (
                <label key={label}>
                  {label}
                  <select
                    disabled={!state.devices.length}
                    value={state.selectedDevice || ""}
                    onChange={(e) => {
                      const id = e.target.value;
                      attempt(() => manager.select(id));
                    }}
                  >
                    <option value="" disabled>
                      Default
                    </option>
                    {state.devices.map((d, i) => (
                      <option key={i} value={d.deviceId}>
                        {d.label || label + " " + (i + 1)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          <button
            title="Leave call"
            className="exit"
            onClick={() => {
              if (mine) send("stop");
              leave();
            }}
          >
            <PhoneOff />
          </button>
        </>,
      )}
      {screen &&
        slot(
          "switcher",
          <button onClick={() => view(!watch)}>
            {watch ? "Show code" : "Watch " + screen.name}
          </button>,
        )}
      {screen &&
        watch &&
        slot(
          "presentation",
          <div className="screen">
            <ParticipantView
              participant={screen}
              trackType="screenShareTrack"
              muteAudio
            />
            <button
              onClick={(e) => e.currentTarget.parentNode.requestFullscreen()}
            >
              {screen.name} is presenting <Maximize />
            </button>
          </div>,
        )}
    </>
  );
}
