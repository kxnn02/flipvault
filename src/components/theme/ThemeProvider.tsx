"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { MotionConfig } from "motion/react";
import type { ThemeMode } from "@/lib/domain/types";
import {
  DEFAULT_THEME_MODE,
  readThemePreference,
  writeThemePreference,
} from "@/lib/theme/theme-storage";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

let themeSwitchRafId: number | null = null;

function applyThemeToDocument(
  mode: ThemeMode,
  suppressTransitions = false
): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  if (suppressTransitions) {
    if (themeSwitchRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(themeSwitchRafId);
      themeSwitchRafId = null;
    }
    root.setAttribute("data-theme-switching", "");
  }
  root.dataset.theme = mode;
  const metaTheme = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );
  if (metaTheme) {
    metaTheme.content = mode === "dark" ? "#0A0B0E" : "#F2F4F7";
  }
  if (suppressTransitions) {
    // Flush styles so buttons snap with surfaces instead of smearing across transitions.
    void root.offsetHeight;
    if (typeof requestAnimationFrame === "function") {
      themeSwitchRafId = requestAnimationFrame(() => {
        themeSwitchRafId = null;
        root.removeAttribute("data-theme-switching");
      });
    } else {
      root.removeAttribute("data-theme-switching");
    }
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(DEFAULT_THEME_MODE);

  useEffect(() => {
    const initial = readThemePreference();
    setThemeState(initial);
    applyThemeToDocument(initial);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    writeThemePreference(next);
    applyThemeToDocument(next, true);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: ThemeMode = current === "light" ? "dark" : "light";
      writeThemePreference(next);
      applyThemeToDocument(next, true);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <MotionConfig reducedMotion="user">
      <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
    </MotionConfig>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
