"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { MonitorIcon, SunIcon, MoonIcon } from "./icons";

export const AppearanceContext = createContext(null);
const choices = { System: MonitorIcon, Light: SunIcon, Dark: MoonIcon };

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
    setMode(choice);
    setTheme(root.dataset.syncTheme);
  }
  return (
    <AppearanceContext.Provider value={{ mode, theme, choose }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export default function Appearance() {
  const { mode, choose } = useContext(AppearanceContext);
  function save(name) {
    choose(name);
    try {
      localStorage.setItem("sync-appearance", name);
    } catch {}
  }
  return (
    <div className="appearance" role="group" aria-label="Appearance">
      {Object.entries(choices).map(([name, Icon]) => (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={name}
          aria-pressed={mode === name}
          onClick={() => save(name)}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
