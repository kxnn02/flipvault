import type { AgingInfo } from "@/lib/domain/types";

interface AgingPillProps {
  aging: AgingInfo;
  onArtwork?: boolean;
}

const DOT_COLORS = {
  urgent: "#F87171",
  warn: "#FBBF24",
  fresh: "#4ADE80",
} as const;

export function AgingPill({ aging, onArtwork = false }: AgingPillProps) {
  if (onArtwork) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full fv-glass-pill fv-tabular max-w-full min-w-0 break-words">
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          aria-hidden="true"
          style={{ backgroundColor: DOT_COLORS[aging.severity] }}
        />
        <span className="min-w-0">{aging.label}</span>
      </span>
    );
  }

  const style =
    aging.severity === "urgent"
      ? { backgroundColor: "var(--fv-red-soft)", color: "var(--fv-red)" }
      : aging.severity === "warn"
        ? { backgroundColor: "var(--fv-amber-soft)", color: "var(--fv-amber)" }
        : {
            backgroundColor: "var(--fv-green-soft)",
            color: "var(--fv-green)",
          };

  return (
    <span
      className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full fv-tabular max-w-full min-w-0 break-words"
      style={style}
    >
      {aging.label}
    </span>
  );
}
