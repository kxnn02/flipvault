import { RotateCcw } from "lucide-react";
import { formatPhp } from "@/lib/domain/format";
import type { WorkspaceSettings } from "@/lib/domain/types";

interface SettingsPreviewProps {
  settings: WorkspaceSettings;
  onResetDemo: () => void;
}

export function SettingsPreview({
  settings,
  onResetDemo,
}: SettingsPreviewProps) {
  const rows = [
    { label: "Budget cap", value: formatPhp(settings.budgetCap) },
    { label: "Default MM fee (buy)", value: formatPhp(settings.defaultMmFeeBuy) },
    {
      label: "Outgoing transfer fee",
      value: formatPhp(settings.defaultTransferFeeOut),
    },
    {
      label: "Incoming transfer fee",
      value: formatPhp(settings.defaultTransferFeeIn),
    },
    {
      label: "Aging thresholds",
      value: `${settings.agingWarnDays}d warn / ${settings.agingUrgentDays}d urgent`,
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="fv-h1 font-bold">Settings</h1>
        <p className="text-xs fv-muted mt-1">
          Demo workspace defaults and local storage controls.
        </p>
      </div>

      <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="px-4 py-3.5 flex items-center justify-between gap-3"
          >
            <span className="fv-muted text-xs font-medium">{row.label}</span>
            <span className="font-semibold fv-tabular text-xs">{row.value}</span>
          </div>
        ))}
      </section>

      <section className="rounded-2xl fv-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold">Reset Demo Sandbox</div>
          <p className="text-xs fv-muted mt-0.5">
            Restore seeded Figma specimen deals and default Cards layout.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemo}
          className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          <span>Reset Demo</span>
        </button>
      </section>
    </div>
  );
}
