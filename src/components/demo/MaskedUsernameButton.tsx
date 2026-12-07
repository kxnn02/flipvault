"use client";

import { Eye, EyeOff } from "lucide-react";

interface MaskedUsernameButtonProps {
  dealCode: string;
  loginUsername: string;
  maskedUsername: string;
  isRevealed: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export function MaskedUsernameButton({
  dealCode,
  loginUsername,
  maskedUsername,
  isRevealed,
  onToggle,
  compact = false,
}: MaskedUsernameButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isRevealed}
      className={
        compact
          ? "min-h-[44px] px-2.5 rounded-full fv-btn-secondary inline-flex items-center gap-1.5 text-xs fv-mono font-medium"
          : "min-h-[44px] px-3 rounded-full fv-btn-secondary inline-flex items-center gap-2 text-xs fv-mono font-semibold"
      }
      translate="no"
    >
      <span>{isRevealed ? loginUsername : maskedUsername}</span>
      <span className="sr-only">
        {isRevealed
          ? ` Hide username for ${dealCode}`
          : ` Reveal username for ${dealCode}`}
      </span>
      {isRevealed ? (
        <EyeOff
          className="w-3.5 h-3.5 shrink-0"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      ) : (
        <Eye
          className="w-3.5 h-3.5 shrink-0"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      )}
    </button>
  );
}
