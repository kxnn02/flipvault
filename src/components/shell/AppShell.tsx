"use client";

import { type ReactNode, useState } from "react";
import {
  BarChart3,
  Clock,
  Layers,
  Plus,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import { FlipVaultMark } from "@/components/brand/FlipVaultMark";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";

export type ShellTab = "overview" | "stock" | "history" | "settings";
export type ToastTone = "info" | "error";

interface AppShellProps {
  activeTab: ShellTab;
  onSelectTab: (tab: ShellTab) => void;
  activeStockCount: number;
  onQuickAddClick: () => void;
  toastMessage: string | null;
  toastTone?: ToastTone;
  onDismissToast?: () => void;
  modeLabel: string;
  storageLabel: string;
  storageValue: string;
  storageCaption: string;
  storagePercent?: number;
  onResetDemo?: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: ShellTab;
  desktopLabel: string;
  mobileLabel: string;
  Icon: typeof Layers;
}> = [
  {
    id: "overview",
    desktopLabel: "Overview",
    mobileLabel: "Overview",
    Icon: BarChart3,
  },
  {
    id: "stock",
    desktopLabel: "In Stock",
    mobileLabel: "Stock",
    Icon: Layers,
  },
  {
    id: "history",
    desktopLabel: "History",
    mobileLabel: "History",
    Icon: Clock,
  },
  {
    id: "settings",
    desktopLabel: "Settings",
    mobileLabel: "Settings",
    Icon: Settings,
  },
];

function DockNavButton({
  item,
  isActive,
  onSelect,
}: {
  item: (typeof NAV_ITEMS)[number];
  isActive: boolean;
  onSelect: (tab: ShellTab) => void;
}) {
  const { id, mobileLabel, Icon } = item;

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-current={isActive ? "page" : undefined}
      className="flex-1 min-w-[44px] min-h-[48px] px-0.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold fv-press"
      style={{
        color: isActive ? "var(--fv-fg)" : "var(--fv-muted)",
      }}
    >
      <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
      <span className="truncate max-w-full">{mobileLabel}</span>
    </button>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  activeStockCount,
  onQuickAddClick,
  toastMessage,
  toastTone = "info",
  onDismissToast,
  modeLabel,
  storageLabel,
  storageValue,
  storageCaption,
  storagePercent = 12,
  onResetDemo,
  children,
}: AppShellProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const clampedStoragePercent = Math.min(100, Math.max(0, storagePercent));

  return (
    <div
      id="workspace-shell"
      data-testid="workspace-shell"
      className="min-h-dvh fv-bg flex flex-col lg:flex-row"
    >
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:min-h-[44px] focus:px-4 focus:rounded-full focus:inline-flex focus:items-center fv-btn-primary text-xs font-bold shadow-sm"
      >
        Skip to content
      </a>

      {/* Desktop Left Sidebar (>= 1024px) */}
      <aside
        data-testid="desktop-sidebar"
        aria-label="Primary navigation"
        className="hidden lg:flex w-64 shrink-0 border-r fv-divider p-5 flex-col justify-between sticky top-0 h-dvh"
        style={{ backgroundColor: "var(--fv-surface)" }}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab("stock")}
              className="flex items-center gap-2.5 min-h-[44px] rounded-xl fv-press"
            >
              <FlipVaultMark className="w-8 h-8" />
              <span className="text-sm font-bold tracking-tight" translate="no">
                FlipVault
              </span>
            </button>
            <ThemeToggleButton compact />
          </div>

          <button
            type="button"
            onClick={onQuickAddClick}
            className="w-full min-h-[44px] rounded-full fv-btn-primary text-sm font-bold flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Add deal</span>
          </button>

          <nav aria-label="Workspace views" className="space-y-1 text-sm">
            {NAV_ITEMS.map(({ id, desktopLabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? "page" : undefined}
                  className="w-full min-h-[44px] flex items-center justify-between px-3.5 rounded-xl font-medium text-left fv-press"
                  style={{
                    backgroundColor: isActive
                      ? "var(--fv-subtle)"
                      : "transparent",
                    color: isActive ? "var(--fv-fg)" : "var(--fv-muted)",
                  }}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className="w-4 h-4 shrink-0"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <span>{desktopLabel}</span>
                  </span>
                  {id === "stock" && (
                    <span
                      data-testid="sidebar-stock-count"
                      className="text-xs px-2 py-0.5 rounded-full fv-tabular font-semibold"
                      style={{
                        backgroundColor: isActive
                          ? "var(--fv-surface)"
                          : "var(--fv-subtle)",
                        color: "var(--fv-fg)",
                      }}
                    >
                      {activeStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t fv-divider space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="fv-muted">{storageLabel}</span>
            <span className="fv-tabular font-semibold">{storageValue}</span>
          </div>
          <div
            role="progressbar"
            aria-label={storageLabel}
            aria-valuenow={clampedStoragePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 rounded-full overflow-hidden fv-subtle"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${clampedStoragePercent}%`,
                backgroundColor: "var(--fv-green)",
              }}
            />
          </div>
          <div className="fv-muted">{storageCaption}</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Quiet Workspace Utility Strip */}
        <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab("stock")}
              className="lg:hidden min-w-[44px] min-h-[44px] w-11 h-11 -ml-1.5 rounded-xl inline-flex items-center justify-center shrink-0 fv-press"
              aria-label="FlipVault Home"
              translate="no"
            >
              <FlipVaultMark className="w-8 h-8" />
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium fv-muted truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                aria-hidden="true"
                style={{ backgroundColor: "var(--fv-green)" }}
              />
              <span>{modeLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <ThemeToggleButton />
            </div>
            {onResetDemo &&
              (confirmingReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingReset(false);
                      onResetDemo();
                    }}
                    className="min-h-[44px] px-3.5 rounded-full text-xs font-bold fv-press"
                    style={{
                      backgroundColor: "var(--fv-red-soft)",
                      color: "var(--fv-red)",
                    }}
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw
                    className="w-3.5 h-3.5 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span>Reset demo</span>
                </button>
              ))}
          </div>
        </header>

        {/* Active View Root */}
        <main
          id="workspace-main"
          tabIndex={-1}
          className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-32 lg:pb-12 outline-none"
        >
          {children}
        </main>

        {/* Floating Translucent Bottom Navigation Dock (Mobile < 1024px) */}
        <nav
          data-testid="mobile-dock"
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-2 sm:px-4 pt-2 pointer-events-none"
          style={{
            paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <div className="pointer-events-auto max-w-md mx-auto fv-dock rounded-[26px] px-1 sm:px-1.5 py-1.5 flex items-center justify-between gap-0.5 sm:gap-1">
            {NAV_ITEMS.slice(0, 2).map((item) => (
              <DockNavButton
                key={item.id}
                item={item}
                isActive={activeTab === item.id}
                onSelect={onSelectTab}
              />
            ))}

            <button
              type="button"
              onClick={onQuickAddClick}
              aria-label="Add new deal"
              className="w-12 h-12 shrink-0 rounded-full fv-btn-primary flex items-center justify-center shadow-sm"
            >
              <Plus className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
            </button>

            {NAV_ITEMS.slice(2).map((item) => (
              <DockNavButton
                key={item.id}
                item={item}
                isActive={activeTab === item.id}
                onSelect={onSelectTab}
              />
            ))}
          </div>
        </nav>

        {/* Dual Live Region Toasts: separate stable polite status and assertive alert regions */}
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none w-[calc(100%-2rem)] max-w-sm flex flex-col items-center gap-2">
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="w-full flex justify-center"
          >
            {toastMessage && toastTone === "info" && (
              <div
                data-testid="workspace-toast"
                data-toast-tone="info"
                className="px-4 py-2 rounded-2xl text-xs font-semibold shadow-lg text-center break-words max-w-full"
                style={{
                  backgroundColor: "var(--fv-fg)",
                  color: "var(--fv-inverse-fg)",
                }}
              >
                <span className="break-words text-center">{toastMessage}</span>
              </div>
            )}
          </div>

          <div
            role="alert"
            aria-live="assertive"
            aria-atomic="true"
            className="w-full flex justify-center"
          >
            {toastMessage && toastTone === "error" && (
              <div
                data-testid="workspace-toast"
                data-toast-tone="error"
                className="pointer-events-auto pl-4 pr-1.5 py-1.5 rounded-2xl text-xs font-semibold shadow-lg flex items-center gap-2 max-w-full"
                style={{
                  backgroundColor: "var(--fv-red)",
                  color: "var(--fv-danger-fg)",
                }}
              >
                <span className="break-words text-left">{toastMessage}</span>
                <button
                  type="button"
                  onClick={onDismissToast}
                  aria-label="Dismiss error notification"
                  className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center shrink-0 fv-press"
                >
                  <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
