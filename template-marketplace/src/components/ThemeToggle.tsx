"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const preference = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", onChange);
  window.addEventListener("stax-theme", onChange);
  return () => {
    media.removeEventListener("change", onChange);
    window.removeEventListener("stax-theme", onChange);
  };
}

function readTheme() {
  const override = document.documentElement.dataset.theme;
  return override ? override === "dark" : window.matchMedia(preference).matches;
}

export function useDarkMode() {
  return useSyncExternalStore(subscribe, readTheme, () => false);
}

export function ThemeToggle() {
  const dark = useDarkMode();
  return (
    <button
      type="button"
      aria-label={dark ? "Use light mode" : "Use dark mode"}
      className="icon-btn"
      onClick={() => {
        document.documentElement.dataset.theme = dark ? "light" : "dark";
        window.dispatchEvent(new Event("stax-theme"));
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
