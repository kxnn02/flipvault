"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

export type JargonTerm = "wtr" | "mm" | "cleanPremier";

export const JARGON_DEFINITIONS: Record<
  JargonTerm,
  { term: string; ariaLabel: string; explanation: string }
> = {
  wtr: {
    term: "WTR",
    ariaLabel: "Explain Welcome to Riot email proof",
    explanation: "Welcome to Riot original creation email proof.",
  },
  mm: {
    term: "MM",
    ariaLabel: "Explain middleman escrow fee",
    explanation: "Group-admin middleman escrow fee.",
  },
  cleanPremier: {
    term: "Clean Premier",
    ariaLabel: "Explain Premier history status",
    explanation: "Clean Premier history & no phone linked.",
  },
};

export function JargonTooltip({
  term,
  align = "left",
}: {
  term: JargonTerm;
  align?: "left" | "center" | "right";
}) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const pointerDownRef = useRef(false);
  const def = JARGON_DEFINITIONS[term];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        wrapperRef.current &&
        event.target instanceof Node &&
        !wrapperRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  const positionClass =
    align === "right"
      ? "right-0"
      : align === "center"
        ? "left-1/2 -translate-x-1/2"
        : "left-0";

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center align-middle"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        data-testid={`jargon-tooltip-trigger-${term}`}
        aria-label={def.ariaLabel}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onPointerDown={() => {
          pointerDownRef.current = true;
        }}
        onClick={(event) => {
          event.stopPropagation();
          pointerDownRef.current = false;
          setOpen((prev) => !prev);
        }}
        onFocus={() => {
          if (pointerDownRef.current) return;
          setOpen(true);
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full fv-muted hover:opacity-100 focus-visible:outline-none focus-visible:ring-2"
        style={{
          backgroundColor: open ? "var(--fv-subtle)" : "transparent",
        }}
      >
        <Info className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          data-testid={`jargon-tooltip-content-${term}`}
          className={`absolute bottom-full mb-2 z-40 ${positionClass} w-max max-w-[230px] rounded-xl fv-surface px-3 py-2 text-xs font-normal leading-relaxed shadow-sm whitespace-normal pointer-events-auto`}
          style={{
            border: "1px solid var(--fv-border-strong)",
            color: "var(--fv-fg)",
          }}
        >
          <span className="font-semibold">{def.term}:</span> {def.explanation}
        </span>
      )}
    </span>
  );
}
