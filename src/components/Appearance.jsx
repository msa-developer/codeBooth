"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Monitor, Sun, Moon } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export const AppearanceContext = createContext(null);
const choices = { System: Monitor, Light: Sun, Dark: Moon };

export function AppearanceProvider({ children }) {
  const [mode, setMode] = useState("System");
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    const root = document.documentElement;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => choose(root.dataset.mode);
    followSystem();
    media.addEventListener("change", followSystem);
    return () => media.removeEventListener("change", followSystem);
  }, []);
  function choose(choice) {
    const root = document.documentElement;
    const dark =
      choice === "System"
        ? matchMedia("(prefers-color-scheme: dark)").matches
        : choice === "Dark";
    root.dataset.mode = choice;
    root.dataset.syncTheme = dark ? "dark" : "light";
    root.classList.toggle("dark", dark);
    setMode(choice);
    setTheme(root.dataset.syncTheme);
  }
  return (
    <AppearanceContext.Provider value={{ mode, theme, choose }}>
      {children}
      <Toaster theme={theme} position="bottom-center" richColors />
    </AppearanceContext.Provider>
  );
}

export default function Appearance({ className }) {
  const { mode, choose } = useContext(AppearanceContext);

  function save(name) {
    if (!name) return;
    choose(name);
    try {
      localStorage.setItem("sync-appearance", name);
    } catch {}
  }

  return (
    <ToggleGroup
      type="single"
      value={mode}
      onValueChange={save}
      aria-label="Appearance"
      className={cn(
        "shrink-0 gap-0 rounded-full border bg-background p-1",
        className,
      )}
    >
      {Object.entries(choices).map(([name, Icon]) => (
        <ToggleGroupItem
          key={name}
          value={name}
          title={name}
          aria-label={name}
          className="size-8 min-w-0 rounded-full p-0 text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-secondary data-[state=on]:text-foreground motion-safe:active:scale-97"
        >
          <Icon className="size-4" strokeWidth={1.5} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
