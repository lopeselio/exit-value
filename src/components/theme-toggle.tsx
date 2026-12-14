"use client";

import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";
const read = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const subscribe = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => o.disconnect();
};

/** Switches between the dark terminal and daylight mode, remembered on this device. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => "dark" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("ev:theme", next);
        } catch {
          /* storage unavailable */
        }
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 text-xs font-bold text-muted-strong hover:text-ink"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span aria-hidden="true">{theme === "dark" ? "☾" : "☀"}</span>
      {theme === "dark" ? "Dark" : "Light"}
    </button>
  );
}

/** Runs before paint so the saved theme applies without a flash. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("ev:theme");if(t==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
