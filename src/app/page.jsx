"use client";

import { toast } from "sonner";
import {
  ArrowRight,
  ArrowUp,
  CodeXml,
  Menu,
  MessageSquare,
  Play,
  ScreenShare,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { gsap, motionQuery, useGSAP, useMotion } from "@/lib/motion";
import { ScrollToPlugin } from "gsap/dist/ScrollToPlugin";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";

import { classifyRoom, roomLoadingMessage } from "../services/roomStatus";
import { newRoomId } from "../services/roomId";
import { post } from "../services/useRoom";
import { SyncMark } from "../components/icons";

gsap.registerPlugin(ScrollToPlugin, ScrollTrigger);

const pageWidth = "mx-auto w-full max-w-7xl";
const container = cn(pageWidth, "px-4 sm:px-6 min-[961px]:px-10");
const sideBorders = "border-x border-border/60";
const framedContainer = cn(container, sideBorders);
const band = cn(framedContainer, "grid gap-8 py-band");
const heading =
  "max-w-[30ch] text-balance text-band leading-[1.12] font-semibold tracking-band";
const pill =
  "h-12 rounded-full px-6 text-base max-md:px-4";
const headerLink =
  "h-13 justify-start rounded-full px-3 text-2xl focus-visible:text-foreground md:h-8 md:text-base";
const desktopHeaderQuery = "(min-width: 48rem)";
const footerLink =
  "h-11 w-fit justify-start rounded-full px-2 text-sm font-normal text-muted-foreground md:h-9";

function Brand({ className }) {
  return (
    <a
      className={cn(
        "mr-auto flex items-center gap-2 font-semibold tracking-tight",
        className,
      )}
      href="#top"
    >
      <SyncMark className="size-7" />
      CodeBooth
    </a>
  );
}

function Links({ className, onClick, activeSection }) {
  const underline = useRef(null);

  useGSAP(() => {
    if (!underline.current) return;
    gsap.to(underline.current, {
      ...(activeSection && { left: activeSection === "features" ? "25%" : "75%" }),
      opacity: activeSection ? 1 : 0,
      duration: matchMedia(motionQuery).matches ? 0.22 : 0,
      ease: "power2.out",
      overwrite: true,
    });
  }, { dependencies: [activeSection] });

  return (
    <nav
      aria-label="Page sections"
      className={cn("relative flex items-center gap-1 text-muted-foreground", className)}
    >
      <Button asChild variant="ghost" className={headerLink}>
        <a href="#features" onClick={onClick} aria-current={activeSection === "features" ? "location" : undefined}>
          Features
        </a>
      </Button>
      <Button asChild variant="ghost" className={headerLink}>
        <a href="#how-it-works" onClick={onClick} aria-current={activeSection === "how-it-works" ? "location" : undefined}>
          How it works
        </a>
      </Button>
      {activeSection !== undefined && (
        <span
          ref={underline}
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/4 h-0.5 w-6 -translate-x-1/2 rounded-full bg-link opacity-0"
        />
      )}
    </nav>
  );
}

const subscribeToCopyrightYear = () => () => {};

function Footer({ start }) {
  // Show the year after hydration so cached HTML stays valid across January 1.
  const year = useSyncExternalStore(
    subscribeToCopyrightYear,
    () => new Date().getUTCFullYear(),
    () => null,
  );

  return (
    <footer className="border-t">
      <div className={cn(pageWidth, sideBorders, "@container bg-card/20")}>
        <div
          className={cn(container, "grid gap-8 py-10 md:grid-cols-2 md:py-14")}
        >
          <div>
            <Brand className="w-fit text-brand" />
            <p className="mt-3 max-w-xs text-pretty text-sm leading-6 text-muted-foreground md:text-base">
              A shared coding workspace for pairing, debugging, and teaching.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-4">
            <div className="grid content-start">
              <h2 className="mb-1 text-sm font-medium">Explore</h2>
              <div className="-ml-2 grid">
                <Button asChild variant="ghost" className={footerLink}>
                  <a href="#features">Features</a>
                </Button>
                <Button asChild variant="ghost" className={footerLink}>
                  <a href="#how-it-works">How it works</a>
                </Button>
              </div>
            </div>
            <div className="grid content-start">
              <h2 className="mb-1 text-sm font-medium">Rooms</h2>
              <div className="-ml-2 grid">
                <Button asChild variant="ghost" className={footerLink}>
                  <a href="#start" onClick={start}>
                    Create room
                  </a>
                </Button>
                <Button asChild variant="ghost" className={footerLink}>
                  <a href="#start" onClick={(event) => start(event, true)}>
                    Join a room
                  </a>
                </Button>
              </div>
            </div>
          </nav>
        </div>
        <div aria-hidden="true" className="select-none border-y pt-4 md:pt-8">
          <div className="h-[0.76em] overflow-hidden pl-[0.06em] text-center text-[18cqw] leading-none font-semibold tracking-[-0.06em] whitespace-nowrap text-secondary">
            Code<span className="text-link/35">Booth</span>
          </div>
        </div>
        <div
          className={cn(
            container,
            "flex items-center justify-between gap-3 py-2 text-sm text-muted-foreground md:py-3",
          )}
        >
          <small className="text-sm">
            © {year === null ? "" : `${year} `}CodeBooth
          </small>
          <Button asChild variant="ghost" className={cn(footerLink, "-mr-2")}>
            <a href="#top">
              Back to top
              <ArrowUp
                aria-hidden="true"
                className="size-3.5"
                data-arrow="up"
              />
            </a>
          </Button>
        </div>
      </div>
    </footer>
  );
}

function Header({ create, scrollToSection, activeSection }) {
  const [open, setOpen] = useState(false);
  const [sheetContent, setSheetContent] = useState(null);
  const overlay = useRef(null);
  const menuMotion = useRef(null);
  const sectionAfterClose = useRef(null);
  const createLink = useRef(null);

  useEffect(() => {
    const desktop = matchMedia(desktopHeaderQuery);
    const close = ({ matches }) => {
      if (matches) setOpen(false);
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  useMotion(() => {
    if (!sheetContent) return;
    const timeline = gsap.timeline({
      defaults: { duration: 0.2, ease: "power2.out" },
      onReverseComplete: () => setOpen(false),
    });
    timeline
      .fromTo(overlay.current, { opacity: 0 }, { opacity: 1 }, 0)
      .fromTo(sheetContent, { opacity: 0, x: -36 }, { opacity: 1, x: 0 }, 0);
    menuMotion.current = timeline;
    return () => {
      menuMotion.current = null;
      if (timeline.reversed()) setOpen(false);
    };
  }, { dependencies: [sheetContent], revertOnUpdate: true });

  function changeMenu(nextOpen) {
    if (!nextOpen && menuMotion.current?.progress() > 0) {
      menuMotion.current.reverse();
      return;
    }
    setOpen(nextOpen);
  }

  function selectSection(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    sectionAfterClose.current = event.currentTarget.hash;
    changeMenu(false);
  }

  function restoreFocus(event) {
    const hash = sectionAfterClose.current;
    sectionAfterClose.current = null;
    if (hash) {
      event.preventDefault();
      const section = document.getElementById(hash.slice(1));
      if (location.hash !== hash) history.pushState(null, "", hash);
      scrollToSection(section);
      section.focus({ preventScroll: true });
    } else if (matchMedia(desktopHeaderQuery).matches) {
      event.preventDefault();
      createLink.current?.focus({ preventScroll: true });
    }
  }

  return (
    <header className="bg-background md:sticky md:top-0 md:z-10">
      <div
        className={cn(
          framedContainer,
          "flex h-14 items-center gap-1.5 md:grid md:h-15 md:grid-cols-[1fr_auto_1fr] md:gap-4",
        )}
      >
        <Brand className="gap-1.5 text-lg md:text-xl [&_svg]:size-6" />
        <Links
          activeSection={activeSection}
          className="hidden md:grid md:grid-cols-2 md:[&_a]:justify-center"
        />
        <div className="flex items-center gap-2 md:justify-self-end">
          <Button
            asChild
            className="h-11 rounded-full px-3 md:h-8 md:px-4"
          >
            <a ref={createLink} href="#start" onClick={create}>
              Create room
            </a>
          </Button>
        </div>
        <Sheet open={open} onOpenChange={changeMenu}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 rounded-full md:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            ref={setSheetContent}
            overlayRef={overlay}
            side="left"
            showCloseButton={false}
            aria-describedby={undefined}
            onCloseAutoFocus={restoreFocus}
            className="gap-0 overflow-y-auto bg-background px-5 py-3 shadow-none data-[side=left]:h-dvh data-[side=left]:w-[85%] data-[side=left]:max-w-72 data-[side=left]:border-0 data-[side=left]:sm:max-w-72"
          >
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto size-11 rounded-full"
                aria-label="Close menu"
              >
                <X className="size-5.5" />
              </Button>
            </SheetClose>
            <Links
              className="my-7 flex-col items-stretch"
              onClick={selectSection}
            />
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

function Capture({ name, className }) {
  return (
    <picture
      className={cn("block max-w-full overflow-hidden rounded-input border", className)}
    >
      <img src={`/previews/${name}-dark.png`} alt="" loading="lazy" className="w-auto" />
    </picture>
  );
}

function HeroPreview() {
  return (
    <div data-hero-preview className="relative isolate mx-auto mt-11 md:mt-28 [@media(max-width:680px)]:max-w-107.5 before:absolute before:-inset-x-4 before:-top-[12%] before:bottom-0 before:-z-10 before:bg-preview-glow sm:before:-inset-x-6 min-[961px]:before:-inset-x-10">
      <picture className="relative block aspect-[2112/1440] overflow-hidden rounded-card mask-[linear-gradient(to_bottom,black_75%,transparent)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:inset-ring-2 after:inset-ring-stage [@media(max-width:680px)]:after:inset-ring-4 [@media(max-width:680px)]:aspect-[800/1176] [@media(width>680px)]:mask-[linear-gradient(to_bottom,black_75%,rgb(0_0_0/65%)_84%,rgb(0_0_0/20%)_89%,transparent_93%)]">
        <source
          media="(max-width: 680px)"
          srcSet="/previews/mobile-dark.png"
          width={800}
          height={1176}
        />
        <img
          src="/previews/room-dark.png"
          alt="A CodeBooth room with teammates, a JavaScript editor, and shared run output."
          width={2112}
          height={1440}
          className="h-full w-full"
        />
      </picture>
    </div>
  );
}

function BackToTop() {
  const [shown, setShown] = useState(false);
  const shortcut = useRef(null);

  useGSAP(() => {
    ScrollTrigger.create({
      trigger: "[data-hero-preview]",
      start: "bottom 12%",
      end: "max",
      onEnter: () => setShown(true),
      onLeaveBack: () => setShown(false),
      onRefresh: (trigger) => setShown(trigger.scroll() >= trigger.start),
    });
  });

  useMotion(() => {
    if (!shortcut.current) return;
    gsap.from(shortcut.current, {
      opacity: 0, y: 6, duration: 0.22, ease: "power2.out", clearProps: "opacity,transform",
    });
  }, { dependencies: [shown], revertOnUpdate: true });

  if (!shown) return null;

  return (
    <Button
      asChild
      variant="outline"
      size="icon"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 size-11 rounded-full bg-card shadow-panel"
    >
      <a ref={shortcut} href="#top" aria-label="Back to top" title="Back to top" data-back-to-top>
        <ArrowUp aria-hidden="true" />
      </a>
    </Button>
  );
}

const previewPanel =
  "overflow-hidden rounded-xl border border-stage-border bg-card shadow-[0_24px_40px_-16px_#000] ring-1 ring-white/5";

const features = [
  {
    title: "Code together",
    body: "See edits live and hand off editor control when it’s your teammate’s turn to type.",
    preview: (
      <div className={cn(previewPanel, "-rotate-3")}>
        <Capture name="run" className="aspect-[840/645] rounded-none border-0" />
        <div className="flex items-center gap-2 border-t bg-background px-3 py-2.5 text-xs font-medium">
          <CodeXml className="size-4 text-link" />
          Maya has control
          <span className="ml-auto rounded-md bg-secondary px-2 py-1 text-secondary-foreground">
            Take control
          </span>
        </div>
      </div>
    ),
  },
  {
    title: "Run code together",
    body: "Run JavaScript, Python, Java, or C++ and see the same output as your teammate.",
    preview: (
      <div className={cn(previewPanel, "rotate-2")}>
        <div className="flex items-center justify-between border-b px-3 py-2.5 text-xs font-medium">
          <span className="text-secondary-foreground">JavaScript</span>
          <span className="flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-primary-foreground">
            <Play className="size-3 fill-current" />
            Run
          </span>
        </div>
        <Capture name="edit" className="rounded-none border-0" />
        <Capture name="output" className="rounded-none border-x-0 border-b-0 [&_img]:w-full" />
        <div className="border-t bg-background px-3 py-2.5 text-xs font-medium text-green-300">
          Run completed
        </div>
      </div>
    ),
  },
  {
    title: "Talk while you code",
    body: "Talk over voice, share your screen, or discuss a line of code in the room chat.",
    preview: (
      <div className="mx-auto w-full max-w-76">
        <div className={cn(previewPanel, "mr-[13%] -rotate-4")}>
          <Capture name="voice" className="rounded-none border-0 [&_img]:w-full" />
          <div className="flex items-center gap-2 border-t px-3 py-2.5 text-xs font-medium text-link">
            <ScreenShare className="size-4" />
            Share screen
          </div>
        </div>
        <div className={cn(previewPanel, "relative -mt-1 ml-[13%] rotate-3 px-4 py-3")}>
          <div className="flex items-center gap-2 text-xs font-medium text-secondary-foreground">
            <MessageSquare className="size-4 text-link" />
            Theo in Chat
          </div>
          <p className="mt-2 text-sm text-pretty">I’ll share my screen.</p>
        </div>
      </div>
    ),
  },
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
    "Choose a language, then select Run to share the output.",
  ],
];

function WorkflowPreview({ children }) {
  const preview = useRef(null);

  useMotion(() => {
    gsap.from(preview.current, {
      opacity: 0.6, duration: 0.18, ease: "power2.out", clearProps: "opacity",
    });
  });

  return (
    <Card ref={preview} data-step-preview className="grid h-80 place-items-center rounded-card bg-[radial-gradient(ellipse_at_50%_60%,var(--stage),var(--background)_88%)] p-4 ring-border/70 sm:h-96 md:h-stage md:p-6">
      {children}
    </Card>
  );
}

function Workflow() {
  const [activeStep, setActiveStep] = useState(steps[0][0]);
  const section = useRef(null);
  const descriptions = "[data-step-description]";

  const { contextSafe } = useGSAP((_, contextSafe) => {
    const motion = matchMedia(motionQuery);
    const handleMotionChange = contextSafe((event) => {
      if (!event.matches) {
        gsap.set(descriptions, { overwrite: true, clearProps: "height,opacity" });
      }
    });

    motion.addEventListener("change", handleMotionChange);
    return () => motion.removeEventListener("change", handleMotionChange);
  }, { scope: section });

  const selectStep = contextSafe((nextStep) => {
    if (matchMedia(motionQuery).matches) {
      for (const description of gsap.utils.toArray(descriptions)) {
        const step = description.dataset.stepDescription;
        if (step !== activeStep && step !== nextStep) continue;

        const opening = step === nextStep;
        gsap.fromTo(description, {
          height: description.getBoundingClientRect().height,
          opacity: getComputedStyle(description).opacity,
        }, {
          height: opening ? description.firstElementChild.offsetHeight : 0,
          opacity: opening ? 1 : 0,
          duration: 0.24,
          ease: "power2.out",
          overwrite: true,
          clearProps: "height,opacity",
        });
      }
    }

    setActiveStep(nextStep);
  });

  return (
    <section
      ref={section}
      id="how-it-works"
      aria-labelledby="workflow-heading"
      tabIndex={-1}
      className={cn(band, "md:scroll-mt-15")}
    >
      <Tabs
        value={activeStep}
        onValueChange={selectStep}
        orientation="vertical"
        className="mx-auto grid w-full max-w-110 items-start gap-5 md:max-w-none md:grid-cols-[clamp(14rem,32%,24rem)_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:gap-8 xl:gap-x-12"
      >
        <h2
          id="workflow-heading"
          className={cn(heading, "min-w-0 text-3xl font-medium wrap-break-word md:text-4xl")}
        >
          How it works
        </h2>
        <TabsList
          aria-label="Room walkthrough"
          variant="line"
          className="h-auto w-full min-w-0 items-stretch gap-1 p-0"
          onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            const tabs = Array.from(
              event.currentTarget.querySelectorAll('[role="tab"]'),
            );
            const step = event.key === "ArrowRight" ? 1 : -1;
            tabs[
              (tabs.indexOf(event.target) + step + tabs.length) % tabs.length
            ].focus();
          }}
        >
          {steps.map(([name, title, description], index) => (
            <TabsTrigger
              key={name}
              value={name}
              className="group/step grid h-auto min-h-12 w-full grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-input px-3 py-3 text-left text-(length:--text-step) leading-6 tracking-step whitespace-normal text-muted-foreground hover:bg-card after:hidden data-active:bg-card! md:min-h-14 md:px-4 md:py-4"
            >
              <span aria-hidden="true" className="text-sm leading-6 tabular-nums group-data-active/step:text-link">
                {index + 1}
              </span>
              <span>
                {title}
                <span
                  aria-hidden="true"
                  data-step-description={name}
                  className="block h-0 overflow-hidden opacity-0 group-data-active/step:h-auto group-data-active/step:opacity-100"
                >
                  <span className="block min-h-11 pt-1 text-sm leading-5 font-normal tracking-normal text-secondary-foreground md:max-xl:min-h-16">
                    {description}
                  </span>
                </span>
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        {steps.map(([name, , description]) => (
          <TabsContent
            key={name}
            value={name}
            className="min-w-0 rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:col-start-2 md:row-span-3 md:row-start-1"
          >
            <p className="sr-only">{description}</p>
            <WorkflowPreview>
              <Capture
                name={name}
                className={cn(
                  "rounded-xl border-stage-border bg-background",
                  name === "invite"
                    // Crop the obsolete branding and theme controls above the room name.
                    ? "[&_img]:-mt-[calc(132/464*100%)] [&_img]:max-h-88 sm:[&_img]:max-h-108 md:[&_img]:max-h-[calc(var(--spacing-stage-image)*680/548)]"
                    : "[&_img]:max-h-71 sm:[&_img]:max-h-87 md:[&_img]:max-h-stage-image",
                )}
              />
            </WorkflowPreview>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

const field =
  "h-11 rounded-lg bg-background px-3 text-base md:text-base dark:bg-background";

function sectionScrollOffset(section) {
  return (
    (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) +
    (parseFloat(getComputedStyle(section).scrollMarginTop) || 0)
  );
}

const HomePage = () => {
  const [NewId, setNewId] = useState("");
  const [user, setUser] = useState("");
  const [roomName, setRoomName] = useState("");
  const nav = useRouter();
  const [isOpeningRoom, startOpeningRoom] = useTransition();
  const submitLocked = useRef(false);
  const [roomInfo, setRoomInfo] = useState(null); // null = unknown/checking
  const [activeSection, setActiveSection] = useState(null);
  const landing = useRef(null);
  const { contextSafe } = useGSAP({ scope: landing });

  useEffect(() => {
    if (!isOpeningRoom) submitLocked.current = false;
  }, [isOpeningRoom]);

  useGSAP(() => {
    // The trigger must be past its start when an anchor lands at its scroll offset.
    const boundary = (section) =>
      `top ${Math.max(window.innerHeight * 0.35, sectionScrollOffset(section) + 1)}px`;

    for (const [section, next] of [["features", "how-it-works"], ["how-it-works", "start"]]) {
      const trigger = document.getElementById(section);
      const endTrigger = document.getElementById(next);
      const update = ({ isActive }) => setActiveSection((current) => {
        if (isActive) return section;
        return current === section ? null : current;
      });
      ScrollTrigger.create({
        trigger,
        start: () => boundary(trigger),
        endTrigger,
        end: () => boundary(endTrigger),
        onToggle: update,
        onRefresh: update,
      });
    }
  }, { scope: landing });

  useMotion(() => {
    gsap.from("[data-hero-preview]", {
      opacity: 0, y: 6, duration: 0.42, ease: "power3.out", clearProps: "opacity,transform",
    });
  }, { scope: landing });

  const scrollToSection = contextSafe((section) => {
    gsap.killTweensOf(window, "scrollTo");
    if (!matchMedia(motionQuery).matches) {
      section.scrollIntoView();
      return;
    }
    const offsetY = sectionScrollOffset(section);
    gsap.to(window, {
      scrollTo: { y: section, offsetY, autoKill: true },
      duration: 0.45,
      ease: "power2.inOut",
    });
  });

  /* Ask the server whether this room ID exists (debounced while typing). */
  useEffect(() => {
    const id = NewId.trim();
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

  function changeRoomId(id) {
    setRoomInfo(null);
    setNewId(id);
  }

  const CreateId = (e) => {
    e?.preventDefault?.();
    changeRoomId(newRoomId());
  };

  const JoinNow = (event) => {
    event.preventDefault();
    if (submitLocked.current) return;
    if (!user.trim()) {
      toast.error("Enter your name so teammates can see you.", {
        duration: 2000,
      });
      return;
    }
    if (action !== "join" && action !== "create" && action !== "unavailable") {
      toast.error(
        action === "nameMismatch"
          ? "Room ID is in use with a different room name. Fix the name or create a new ID."
          : "Enter a room ID and room name first.",
        { duration: 2500 },
      );
      return;
    }
    const form = event.currentTarget;
    submitLocked.current = true;
    startOpeningRoom(async () => {
      // Enter can beat the debounced lookup. Check before navigating in that case.
      if (!roomInfo || roomInfo.error) {
        const info = await lookup(NewId.trim());
        if (
          !form.isConnected ||
          form.elements["room-id"].value !== NewId ||
          form.elements["room-name"].value !== roomName ||
          form.elements.username.value !== user
        )
          return;
        setRoomInfo(info);
        if (
          info.error ||
          classifyRoom({ roomId: NewId, roomName, serverRoom: info }) === "nameMismatch"
        ) {
          return;
        }
      }
      const room = { roomId: NewId.trim(), roomName: roomName.trim(), username: user.trim() };
      const key = "sync:" + room.roomId;
      const savedToken = sessionStorage.getItem(key);
      try {
        const { token, created } = await post("rooms/join", { ...room, token: savedToken }).catch((error) => {
          if (error.status !== 401 || !savedToken) throw error;
          return post("rooms/join", room);
        });
        sessionStorage.setItem(key, token);
        sessionStorage.setItem("creatingRoom", created ? room.roomId : "");
      } catch (error) {
        toast.error(error.message);
        return;
      }
      sessionStorage.setItem("username", room.username);
      sessionStorage.setItem("roomName", room.roomName);
      // Re-enter the transition so it tracks navigation after an awaited lookup.
      startOpeningRoom(() => {
        nav.push(`/editor/${encodeURIComponent(room.roomId)}`);
      });
    });
  };

  const ready =
    Boolean(user.trim()) && (action === "join" || action === "create" || action === "unavailable");

  function start(event, join = false) {
    event.preventDefault();
    if (!join && !NewId.trim()) CreateId();
    if (location.hash !== "#start") history.pushState(null, "", "#start");
    scrollToSection(document.getElementById("start"));
    document
      .getElementById(join ? "room-id" : "room-name")
      .focus({ preventScroll: true });
  }
  function navigateSection(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const section = document.getElementById(link.hash.slice(1));
    if (!section) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    section.focus({ preventScroll: true });
    scrollToSection(section);
  }

  return (
    <div id="top" ref={landing} onClick={navigateSection} tabIndex={-1}>
      <Header create={start} scrollToSection={scrollToSection} activeSection={activeSection} />
      <main>
        <section className={cn(framedContainer, "pt-8 md:pt-hero")}>
          <h1 className="text-hero font-medium tracking-display">
            Code together,{" "}
            <span className="block text-link">in real time.</span>
          </h1>
          <p className="mt-4 mb-6 max-w-[34ch] text-balance text-base text-secondary-foreground md:max-w-none">
            Edit and run code in one shared browser workspace.
          </p>
          <div className="flex items-center gap-3">
            <Button asChild className={cn(pill, "text-sm")}>
              <a href="#start" onClick={start}>
                Create room
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              className={cn(
                pill,
                "bg-card text-sm hover:bg-secondary dark:border-border dark:bg-card dark:hover:bg-secondary",
              )}
            >
              <a href="#start" onClick={(event) => start(event, true)}>
                Join a room
              </a>
            </Button>
          </div>
          <HeroPreview />
        </section>
        <section
          className={cn(band, "gap-y-10 pt-14 md:gap-y-16 md:pt-28")}
          id="features"
          aria-labelledby="features-heading"
          tabIndex={-1}
        >
          <div className="mx-auto w-full max-w-110 md:max-w-none">
            <h2
              id="features-heading"
              className={cn(heading, "text-3xl font-medium md:text-4xl")}
            >
              Inside a CodeBooth room
            </h2>
            <p className="mt-2 text-lg text-pretty text-muted-foreground md:text-xl">
              A shared workspace for pairing, debugging, and teaching.
            </p>
          </div>
          <div
            className="grid gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3 xl:gap-x-8"
          >
            {features.map(({ title, body, preview }) => (
              <article
                key={title}
                className="mx-auto w-full max-w-110 md:max-w-none"
              >
                <Card
                  aria-hidden="true"
                  className="aspect-4/5 justify-center rounded-card bg-[radial-gradient(ellipse_at_65%_35%,var(--stage),var(--background)_78%)] px-[8%] py-0 shadow-none ring-1 ring-inset ring-white/7"
                >
                  {preview}
                </Card>
                <h3 className="mt-6 mb-2 text-balance text-xl leading-tight font-medium tracking-feature md:text-2xl">
                  {title}
                </h3>
                <p className="max-w-[65ch] text-pretty text-secondary-foreground">
                  {body}
                </p>
              </article>
            ))}
          </div>
        </section>
        <Separator />
        <Workflow />
        <Separator />
        <section
          id="start"
          aria-labelledby="start-heading"
          className={cn(band, "md:scroll-mt-15")}
        >
          <Card className="mx-auto grid w-full max-w-110 gap-0 rounded-card border bg-background p-0 ring-0 md:max-w-none md:grid-cols-2">
            <div className="grid content-center border-b bg-[radial-gradient(ellipse_at_bottom_left,var(--stage),var(--background)_75%)] p-5 sm:p-8 md:border-r md:border-b-0 lg:p-12">
              <h2
                id="start-heading"
                className={cn(heading, "text-3xl font-medium md:text-4xl lg:text-[2.75rem]")}
              >
                Start a room
              </h2>
              <p className="mt-3 max-w-[34ch] text-pretty text-base text-secondary-foreground lg:text-lg">
                Generate a room ID to start, or enter a teammate’s ID to join.
              </p>
            </div>
            <div className="bg-card p-5 sm:p-8 lg:p-12">
              <form className="mx-auto grid max-w-110 gap-4" onSubmit={JoinNow}>
                <div className="grid gap-2">
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <Label htmlFor="room-id">Room ID</Label>
                    <Button
                      variant="ghost"
                      className="-my-2 -mr-2 h-11 rounded-full px-2 text-link hover:text-link"
                      type="button"
                      onClick={CreateId}
                    >
                      {NewId ? "New ID" : "Generate ID"}
                    </Button>
                  </div>
                  <Input
                    className={field}
                    id="room-id"
                    type="text"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Paste or generate an ID"
                    value={NewId}
                    onChange={(e) => changeRoomId(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="room-name">Room name</Label>
                  <Input
                    className={field}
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
                    <p
                      role="alert"
                      id="room-name-error"
                      className="text-sm leading-[1.55] text-destructive"
                    >
                      Wrong room name for this ID. Enter the exact room name or
                      generate a new ID.
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="username">Your name</Label>
                  <Input
                    className={field}
                    id="username"
                    type="text"
                    autoComplete="off"
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    placeholder="How teammates see you"
                  />
                </div>
                <div className="mt-1">
                  <Button
                    className={cn(
                      pill,
                      "w-full gap-2 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100",
                    )}
                    type="submit"
                    disabled={!ready || isOpeningRoom}
                    aria-busy={isOpeningRoom}
                  >
                    {action === "unavailable" ? "Retry room lookup" : action === "create" ? "Create room" : "Join room"}
                    {isOpeningRoom ? <Spinner /> : (
                      <ArrowRight aria-hidden="true" data-arrow="right" />
                    )}
                  </Button>
                  <p
                    role="status"
                    className="mt-2 text-center text-sm leading-5 text-secondary-foreground empty:sr-only"
                  >
                    {isOpeningRoom
                      ? roomInfo && !roomInfo.error
                        ? roomLoadingMessage(action === "create")
                        : "Checking room…"
                      : action === "join"
                        ? "Room found. Ready to join."
                        : action === "create"
                          ? "Your room will open when you continue."
                          : roomInfo?.error || ""}
                  </p>
                </div>
              </form>
            </div>
          </Card>
        </section>
      </main>
      <Footer start={start} />
      <BackToTop />
    </div>
  );
};
export default HomePage;

function lookup(id) {
  return fetch("/api/rooms/status?roomId=" + encodeURIComponent(id), {
    signal: AbortSignal.timeout(3000),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error("Room lookup failed");
      return response.json();
    })
    .catch(() => ({ error: "Room lookup is unavailable. Try again shortly." }));
}
