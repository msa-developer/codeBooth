import {
  CodeXml,
  Hand,
  PanelRightClose,
  PanelRightOpen,
  WifiOff,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const fade = "motion-safe:transition-opacity motion-safe:duration-150";
const header = "flex h-13.5 shrink-0 items-center gap-2 border-b px-3";
const countStyle =
  "grid h-5 min-w-5 place-items-center rounded-md bg-secondary px-1.5 text-xs text-muted-foreground tabular-nums";

function Roster({ collapsed = false, tilesRef, ...roster }) {
  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:thin]">
      <div ref={tilesRef} className="peer" hidden={collapsed} />
      <div className={collapsed ? undefined : "peer-[:not(:empty)]:hidden"}>
        <RoomMembers {...roster} collapsed={collapsed} />
      </div>
    </div>
  );
}

export function RoomMembers({ people, self, owner, collapsed = false }) {
  const ordered = [...people].sort((a, b) => Number(b.hand) - Number(a.hand));
  return (
    <ul aria-label="Room members" className="space-y-0.5 px-3 py-2.5">
      {ordered.map(({ id, name, online, hand }) => {
        const isSelf = id === self;
        let StatusIcon, status;
        if (!online) {
          StatusIcon = WifiOff;
          status = "Offline";
        } else if (hand) {
          StatusIcon = Hand;
          status = "Hand raised";
        } else if (id === owner) {
          StatusIcon = CodeXml;
          status = "Has editing control";
        } else {
          status = "Online";
        }
        if (online && hand && id === owner) status = "Hand raised, has editing control";
        return (
          <li
            key={id}
            title={`${name}${isSelf ? " (you)" : ""} · ${status}`}
            className="flex h-10 items-center gap-2 rounded-lg hover:bg-secondary/60 motion-safe:transition-colors"
          >
            <div aria-hidden="true" className="grid w-10 shrink-0 place-items-center">
              <Avatar className={cn("overflow-visible", !online && "opacity-70")}>
                <AvatarFallback className="border border-stage-border bg-stage text-xs font-medium">
                  {name.charAt(0).toUpperCase()}
                </AvatarFallback>
                {collapsed ? (
                  <span
                    className={cn(
                      "absolute -right-0.5 -bottom-0.5 grid size-3.5 place-items-center rounded-full border border-background bg-secondary text-muted-foreground",
                      online && "text-link",
                    )}
                  >
                    {StatusIcon ? (
                      <StatusIcon className="size-2.5" />
                    ) : (
                      <span className="size-1.5 rounded-full bg-connected" />
                    )}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border border-background",
                      online ? "bg-connected" : "bg-muted-foreground",
                    )}
                  />
                )}
              </Avatar>
            </div>
            <span
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 pr-2 whitespace-nowrap",
                fade,
                collapsed && "opacity-0",
              )}
            >
              <span className="flex min-w-0 items-baseline gap-1">
                <span className="truncate">{name}</span>
                {isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
              </span>
              <span className="sr-only">, {status}</span>
              {StatusIcon && (
                <StatusIcon
                  aria-hidden="true"
                  className={cn("ml-auto size-3.5 shrink-0", online ? "text-link" : "text-muted-foreground")}
                />
              )}
              {online && hand && id === owner && (
                <CodeXml aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ParticipantsSidebar({ collapsed, toggle, toggleRef, ...roster }) {
  const action = collapsed ? "Expand participants" : "Collapse participants";
  return (
    <aside
      aria-label="Participants sidebar"
      className={cn(
        "hidden shrink-0 flex-col overflow-hidden border-l bg-background motion-safe:transition-[width] motion-safe:duration-250 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] room:flex",
        collapsed ? "w-16" : "w-[min(24%,20rem)]",
      )}
    >
      <div className={header}>
        <Button
          ref={toggleRef}
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label={action}
          aria-expanded={!collapsed}
          aria-controls="editor-participants"
          title={action}
          onClick={toggle}
          className="size-10 text-muted-foreground"
        >
          <span aria-hidden="true" className="grid place-items-center">
            <PanelRightClose
              className={cn("col-start-1 row-start-1 size-4", fade, collapsed && "opacity-0")}
            />
            <PanelRightOpen
              className={cn("col-start-1 row-start-1 size-4", fade, !collapsed && "opacity-0")}
            />
          </span>
        </Button>
        <div
          aria-hidden={collapsed}
          className={cn(
            "flex min-w-max flex-1 items-center justify-between gap-2 pr-0.5",
            fade,
            collapsed && "opacity-0",
          )}
        >
          <h2 className="font-semibold">Participants</h2>
          <span className={countStyle}>{roster.people.length}</span>
        </div>
      </div>
      <div id="editor-participants" className="flex min-h-0 flex-1 flex-col">
        <Roster collapsed={collapsed} {...roster} />
      </div>
    </aside>
  );
}

function ParticipantsSheet({ onCloseAutoFocus, ...roster }) {
  return (
    <SheetContent
      side="left"
      showCloseButton={false}
      aria-describedby={undefined}
      onCloseAutoFocus={onCloseAutoFocus}
      overlayClassName="motion-safe:data-[state=open]:animate-participants-fade-in motion-safe:data-[state=closed]:animate-participants-fade-out"
      className="gap-0 bg-background data-[side=left]:h-dvh data-[side=left]:w-[min(17rem,82vw)] motion-safe:data-[state=open]:animate-participants-slide-in motion-safe:data-[state=closed]:animate-participants-slide-out"
    >
      <div className={header}>
        <SheetTitle className="text-sm font-semibold">Participants</SheetTitle>
        <span className={countStyle}>{roster.people.length}</span>
        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Close participants"
            className="ml-auto text-muted-foreground"
          >
            <X aria-hidden="true" />
          </Button>
        </SheetClose>
      </div>
      <Roster {...roster} />
    </SheetContent>
  );
}

export { ParticipantsSidebar, ParticipantsSheet };
