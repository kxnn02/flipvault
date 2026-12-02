"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ClosedDeal,
  DealSummary,
  OverviewMetrics,
  StockViewMode,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import {
  createDemoWorkspaceRepository,
  type DemoWorkspaceRepository,
} from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";
import { AppShell, type ShellTab } from "@/components/shell/AppShell";
import { HistoryPreview } from "./HistoryPreview";
import { InStockView } from "./InStockView";
import { OverviewPreview } from "./OverviewPreview";
import { SettingsPreview } from "./SettingsPreview";

const INITIAL_EPOCH = new Date("2026-04-10T12:00:00.000Z");

interface WorkspaceViewState {
  snapshot: WorkspaceSnapshot;
  inStockSummaries: DealSummary[];
  closedDeals: ClosedDeal[];
  overviewMetrics: OverviewMetrics;
}

function readWorkspaceState(
  repo: DemoWorkspaceRepository,
  at: Date
): WorkspaceViewState {
  return {
    snapshot: repo.loadSnapshot(),
    inStockSummaries: repo.listInStockSummaries(at),
    closedDeals: repo.listClosedDeals(),
    overviewMetrics: repo.getOverviewMetrics(at),
  };
}

export function DemoWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceViewState>(() => {
    const initialRepo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => INITIAL_EPOCH,
    });
    return readWorkspaceState(initialRepo, INITIAL_EPOCH);
  });
  const [activeTab, setActiveTab] = useState<ShellTab>("stock");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repoRef = useRef<DemoWorkspaceRepository | null>(null);

  const getRepo = useCallback(() => {
    if (!repoRef.current) {
      repoRef.current = createDemoWorkspaceRepository();
    }
    return repoRef.current;
  }, []);

  useEffect(() => {
    const repo = getRepo();
    setWorkspace(readWorkspaceState(repo, new Date()));

    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [getRepo]);

  const showToast = useCallback((message: string, haptic = false) => {
    if (haptic && typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(8);
    }
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const handleChangeViewMode = useCallback(
    (mode: StockViewMode) => {
      const repo = getRepo();
      repo.setStockViewMode(mode);
      setWorkspace(readWorkspaceState(repo, new Date()));
    },
    [getRepo]
  );

  const handleToggleReveal = useCallback((dealId: string) => {
    setRevealedIds((current) => ({
      ...current,
      [dealId]: !current[dealId],
    }));
  }, []);

  const handleResetDemo = useCallback(() => {
    const repo = getRepo();
    repo.resetDemo();
    setWorkspace(readWorkspaceState(repo, new Date()));
    setRevealedIds({});
    showToast("Demo sandbox reset", true);
  }, [getRepo, showToast]);

  const handleQuickAddClick = useCallback(() => {
    showToast("Quick-Add sheet coming next");
  }, [showToast]);

  const { snapshot, inStockSummaries, closedDeals, overviewMetrics } = workspace;

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeStockCount={inStockSummaries.length}
      onQuickAddClick={handleQuickAddClick}
      toastMessage={toastMessage}
      modeLabel="Demo sandbox"
      storageLabel="Demo storage"
      storageValue="Local only"
      storageCaption="Zero passwords stored"
      onResetDemo={handleResetDemo}
    >
      {activeTab === "stock" && (
        <InStockView
          summaries={inStockSummaries}
          viewMode={snapshot.preferences.stockViewMode}
          onChangeViewMode={handleChangeViewMode}
          revealedIds={revealedIds}
          onToggleReveal={handleToggleReveal}
        />
      )}

      {activeTab === "overview" && (
        <OverviewPreview
          metrics={overviewMetrics}
          onGoToStock={() => setActiveTab("stock")}
        />
      )}

      {activeTab === "history" && <HistoryPreview closedDeals={closedDeals} />}

      {activeTab === "settings" && (
        <SettingsPreview
          settings={snapshot.settings}
          onResetDemo={handleResetDemo}
        />
      )}
    </AppShell>
  );
}
