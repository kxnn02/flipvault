"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  BarChart3,
  Clock,
  Layers,
  Plus,
  RotateCcw,
  Settings,
} from "lucide-react";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";

export type ShellTab = "overview" | "stock" | "history" | "settings";

interface AppShellProps {
  activeTab: ShellTab;
  onSelectTab: (tab: ShellTab) => void;
  activeStockCount: number;
  onResetDemo: () => void;
  onQuickAddClick: () => void;
  toastMessage: string | null;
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

export function AppShell({
  activeTab,
  onSelectTab,
  activeStockCount,
  onResetDemo,
  onQuickAddClick,
  toastMessage,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh fv-bg flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar (>= 1024px) */}
      <aside
        data-testid="desktop-sidebar"
        aria-label="Primary navigation"
        className="hidden lg:flex w-64 shrink-0 border-r fv-divider p-5 flex-col justify-between sticky top-0 h-dvh"
        style={{ backgroundColor: "var(--fv-surface)" }}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex items-center gap-2.5 min-h-[44px] rounded-xl fv-press"
            >
              <span
                className="w-8 h-8 rounded-xl fv-btn-primary flex items-center justify-center font-bold text-xs tracking-tight"
                translate="no"
              >
                FV
              </span>
              <span className="text-sm font-bold tracking-tight" translate="no">
                FlipVault
              </span>
            </Link>
            <ThemeToggleButton compact />
          </div>

          <button
            type="button"
            onClick={onQuickAddClick}
            className="w-full min-h-[44px] rounded-full fv-btn-primary text-sm font-bold flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Add Deal</span>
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
            <span className="fv-muted">Demo storage</span>
            <span className="fv-tabular font-semibold">Local only</span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden fv-subtle">
            <div
              className="h-full w-[12%] rounded-full"
              style={{ backgroundColor: "var(--fv-green)" }}
            />
          </div>
          <div className="fv-muted">Zero passwords stored</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Quiet Demo Utility Strip */}
        <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="lg:hidden w-8 h-8 rounded-xl fv-btn-primary flex items-center justify-center font-bold text-xs shrink-0"
              aria-label="FlipVault Home"
              translate="no"
            >
              FV
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium fv-muted truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                aria-hidden="true"
                style={{ backgroundColor: "var(--fv-green)" }}
              />
              <span>Demo sandbox</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <ThemeToggleButton />
            </div>
            <button
              type="button"
              onClick={onResetDemo}
              className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span>Reset Demo</span>
            </button>
          </div>
        </header>

        {/* Active View Root */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-32 lg:pb-12">
          {children}
        </main>

        {/* Floating Translucent Bottom Navigation Dock (Mobile < 1024px) */}
        <nav
          data-testid="mobile-dock"
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-4 pt-2 pointer-events-none"
          style={{
            paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <div className="pointer-events-auto max-w-md mx-auto fv-dock rounded-[26px] px-1.5 py-1.5 flex items-center justify-between gap-1">
            {NAV_ITEMS.slice(0, 2).map(({ id, mobileLabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? "page" : undefined}
                  className="flex-1 min-w-[54px] min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold fv-press"
                  style={{
                    color: isActive ? "var(--fv-fg)" : "var(--fv-muted)",
                  }}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                  <span>{mobileLabel}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onQuickAddClick}
              aria-label="Add new deal"
              className="w-12 h-12 shrink-0 rounded-full fv-btn-primary flex items-center justify-center shadow-sm"
            >
              <Plus className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
            </button>

            {NAV_ITEMS.slice(2).map(({ id, mobileLabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? "page" : undefined}
                  className="flex-1 min-w-[54px] min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold fv-press"
                  style={{
                    color: isActive ? "var(--fv-fg)" : "var(--fv-muted)",
                  }}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                  <span>{mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Live Region Toast */}
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
        >
          {toastMessage && (
            <div
              className="px-4 py-2 rounded-full text-xs font-semibold shadow-lg whitespace-nowrap"
              style={{
                backgroundColor: "var(--fv-fg)",
                color: "var(--fv-bg)",
              }}
            >
              {toastMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
