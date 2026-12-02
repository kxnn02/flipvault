"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({
  compact = false,
  className = "",
}: ThemeToggleButtonProps) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  const nextLabel = isLight ? "Dark" : "Light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      aria-pressed={!isLight}
      className={
        compact
          ? `min-h-[44px] min-w-[44px] w-11 h-11 rounded-full fv-btn-secondary inline-flex items-center justify-center ${className}`
          : `min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${className}`
      }
    >
      {isLight ? (
        <Moon className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <Sun className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      )}
      {!compact && <span>{nextLabel}</span>}
    </button>
  );
}
