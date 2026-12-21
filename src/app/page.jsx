"use client";

import { useToast } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { classifyRoom } from "../services/roomStatus";
import { newRoomId } from "../services/roomId";
import Appearance from "../components/Appearance";
import { SyncMark, MenuIcon, CloseIcon } from "../components/icons";

function Brand() {
  return (
    <a className="brand" href="#top">
      <span className="brand-mark">
        <SyncMark />
      </span>
      Sync
    </a>
  );
}

function Links({ onClick }) {
  return (
    <nav className="links" onClick={onClick}>
      <a href="#features">Features</a>
      <a href="#how-it-works">How it works</a>
    </nav>
  );
}

function Header({ create }) {
  const drawer = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 0);
    const desktop = matchMedia("(min-width: 768px)");
    const close = () => drawer.current.close();
    scroll();
    window.addEventListener("scroll", scroll);
    desktop.addEventListener("change", close);
    return () => {
      window.removeEventListener("scroll", scroll);
      desktop.removeEventListener("change", close);
    };
  }, []);
  return (
    <header className={scrolled ? "scrolled" : ""}>
      <div className="container bar">
        <Brand />
        <Links />
        <Appearance />
        <a href="#start" className="pill primary" onClick={create}>
          Create room
        </a>
        <button
          className="menu-button"
          aria-label="Open menu"
          aria-haspopup="dialog"
          onClick={() => drawer.current.showModal()}
        >
          <MenuIcon />
        </button>
      </div>
      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div className="drawer">
          <button
            className="menu-button"
            aria-label="Close menu"
            onClick={() => drawer.current.close()}
          >
            <CloseIcon />
          </button>
          <Links onClick={() => drawer.current.close()} />
          <Appearance />
        </div>
      </dialog>
    </header>
  );
}

function Capture({ name, alt = "", hero = false }) {
  return ["light", "dark"].map((mode) => (
    <picture key={mode} className={mode}>
      {hero && (
        <source
          media="(max-width: 680px)"
          srcSet={`/previews/mobile-${mode}.png`}
        />
      )}
      <img
        src={`/previews/${name}-${mode}.png`}
        alt={alt}
        loading={hero ? "eager" : "lazy"}
      />
    </picture>
  ));
}

const features = [
  [
    "edit",
    "Edit together",
    "Follow every change live and take control when it’s your turn to type.",
  ],
  [
    "output",
    "Run in the room",
    "Run JavaScript, Python, Java, or C++ and see the same output as your teammate.",
  ],
  [
    "voice",
    "Talk while you code",
    "Talk through a change, share your screen, or discuss a line in chat.",
  ],
];

const steps = [
  [
    "setup",
    "Create a room",
    "Generate an ID, name your room, and enter your name.",
  ],
  [
    "invite",
    "Invite a teammate",
    "Copy the room ID and send it with the exact room name.",
  ],
  [
    "run",
    "Edit and run together",
    "Choose a language and press Run to share the result.",
  ],
];

function Workflow() {
  const [index, setIndex] = useState(0);
  function move(event) {
    const next = {
      ArrowRight: (index + 1) % steps.length,
      ArrowDown: (index + 1) % steps.length,
      ArrowLeft: (index + steps.length - 1) % steps.length,
      ArrowUp: (index + steps.length - 1) % steps.length,
      Home: 0,
      End: steps.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setIndex(next);
    event.currentTarget.children[next].focus();
  }
  return (
    <section id="how-it-works" className="band workflow">
      <div>
        <h2>How it works</h2>
        <div
          role="tablist"
          aria-label="Room setup"
          aria-orientation="vertical"
          onKeyDown={move}
        >
          {steps.map(([name, title], i) => (
            <button
              role="tab"
              key={name}
              id={name + "-tab"}
              aria-selected={i === index}
              aria-controls="instruction"
              tabIndex={index === i ? 0 : -1}
              onClick={() => setIndex(i)}
            >
              {title}
            </button>
          ))}
        </div>
      </div>
      <div
        id="instruction"
        role="tabpanel"
        aria-labelledby={steps[index][0] + "-tab"}
        tabIndex={0}
      >
        <p>{steps[index][2]}</p>
        <div className="stage">
          <Capture key={index} name={steps[index][0]} />
        </div>
      </div>
    </section>
  );
}
const HomePage = () => {
  const toast = useToast();
  const [NewId, setNewId] = useState("");
  const [user, setUser] = useState("");
  const [roomName, setRoomName] = useState("");
  const nav = useRouter();
  const [roomInfo, setRoomInfo] = useState(null); // null = unknown/checking

  /* Ask the server whether this room ID exists (debounced while typing). */
  useEffect(() => {
    const id = NewId.trim();
    setRoomInfo(null);
    if (!id) return;
    let active = true;
    const timer = setTimeout(() => {
      lookup(id).then((info) => {
        if (active) setRoomInfo(info);
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [NewId]);

  const action = classifyRoom({
    roomId: NewId,
    roomName,
    serverRoom: roomInfo,
  });
  const nameWrong = action === "nameMismatch";

  const CreateId = (e) => {
    e?.preventDefault?.();
    setNewId(newRoomId());
  };

  const JoinNow = async (event) => {
    event.preventDefault();
    if (!user.trim()) {
      toast({
        status: "error",
        description: "Enter your name so teammates can see you.",
        duration: 2000,
      });
      return;
    }
    if (action !== "join" && action !== "create") {
      toast({
        status: "error",
        description:
          action === "nameMismatch"
            ? "Room ID is in use with a different room name. Fix the name or create a new ID."
            : "Enter a room ID and room name first.",
        duration: 2500,
      });
      return;
    }
    // Enter can beat the debounced lookup. Check before navigating in that case.
    if (!roomInfo) {
      const form = event.currentTarget;
      const info = await lookup(NewId.trim());
      if (
        !form.isConnected ||
        form.elements["room-id"].value !== NewId ||
        form.elements["room-name"].value !== roomName ||
        form.elements.username.value !== user
      )
        return;
      if (
        info &&
        classifyRoom({ roomId: NewId, roomName, serverRoom: info }) ===
          "nameMismatch"
      ) {
        setRoomInfo(info);
        return;
      }
    }
    sessionStorage.setItem("username", user.trim());
    sessionStorage.setItem("roomName", roomName.trim());
    nav.push(`/editor/${encodeURIComponent(NewId.trim())}`);
  };

  const ready =
    Boolean(user.trim()) && (action === "join" || action === "create");

  function start(event, join = false) {
    event.preventDefault();
    if (!join && !NewId.trim()) CreateId();
    if (location.hash !== "#start") history.pushState(null, "", "#start");
    document.getElementById("start").scrollIntoView();
    document
      .getElementById(join ? "room-id" : "room-name")
      .focus({ preventScroll: true });
  }
  return (
    <div className="home" id="top">
      <Header create={start} />
      <main className="container">
        <section className="hero">
          <h1>Code together, in real time.</h1>
          <p>Edit and run code in one shared browser workspace.</p>
          <div className="actions">
            <a className="pill primary" href="#start" onClick={start}>
              Create room
            </a>
            <a
              className="pill"
              href="#start"
              onClick={(event) => start(event, true)}
            >
              Join a room
            </a>
          </div>
          <div className="preview">
            <Capture
              name="room"
              hero
              alt="Maya and Theo in Sync running a JavaScript loop that prints a greeting for each teammate."
            />
          </div>
        </section>
        <section className="band" id="features" aria-label="Features">
          <h2>Inside a Sync room</h2>
          <div className="features">
            {features.map(([name, title, body]) => (
              <article key={name}>
                <div className="sample">
                  <Capture name={name} />
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <Workflow />
        <section className="band setup" id="start">
          <div>
            <h2>Start a room</h2>
            <p>
              Generate a new ID or paste one from a teammate to join their room.
            </p>
          </div>
          <form onSubmit={JoinNow}>
            <div className="id-label">
              <label htmlFor="room-id">Room ID</label>
              <button type="button" onClick={CreateId}>
                {NewId ? "New ID" : "Generate ID"}
              </button>
            </div>
            <input
              id="room-id"
              type="text"
              autoComplete="off"
              placeholder="Paste or generate an ID"
              value={NewId}
              onChange={(e) => setNewId(e.target.value)}
            />
            <label htmlFor="room-name">Room name</label>
            <input
              id="room-name"
              type="text"
              autoComplete="off"
              placeholder="e.g. Pair practice"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              aria-invalid={nameWrong}
              aria-describedby={nameWrong ? "room-name-error" : undefined}
            />
            {nameWrong && (
              <p role="alert" id="room-name-error">
                Wrong room name for this ID. Enter the exact room name or
                generate a new ID.
              </p>
            )}
            <label htmlFor="username">Your name</label>
            <input
              id="username"
              type="text"
              autoComplete="off"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              placeholder="How teammates see you"
            />
            <button className="pill primary" type="submit" disabled={!ready}>
              {action === "create" ? "Create room" : "Join room"}
            </button>
            <p role="status">
              {action === "join"
                ? "Room found. Ready to join."
                : action === "create"
                  ? "Your room will open when you continue."
                  : ""}
            </p>
          </form>
        </section>
      </main>
      <footer className="container bar">
        <Brand />
        <Links />
        <Appearance />
      </footer>
    </div>
  );
};
export default HomePage;

function lookup(id) {
  return fetch("/api/rooms/status?roomId=" + encodeURIComponent(id), {
    signal: AbortSignal.timeout(3000),
  })
    .then((r) => r.json())
    .catch(() => null);
}
