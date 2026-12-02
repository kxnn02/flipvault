"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateOverviewMetrics,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type { StockViewMode, WorkspaceSnapshot } from "@/lib/domain/types";
import { createDemoWorkspaceRepository } from "@/lib/repository/demo-repository";
import { AppShell, type ShellTab } from "@/components/shell/AppShell";
import { HistoryPreview } from "./HistoryPreview";
import { InStockView } from "./InStockView";
import { OverviewPreview } from "./OverviewPreview";
import { SettingsPreview } from "./SettingsPreview";

const INITIAL_EPOCH = new Date("2026-04-10T12:00:00.000Z");

export function DemoWorkspace() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(() =>
    createDemoSeedSnapshot(INITIAL_EPOCH)
  );
  const [referenceNow, setReferenceNow] = useState<Date>(INITIAL_EPOCH);
  const [activeTab, setActiveTab] = useState<ShellTab>("stock");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const repoRef = useRef<ReturnType<typeof createDemoWorkspaceRepository> | null>(
    null
  );

  const getRepo = useCallback(() => {
    if (!repoRef.current) {
      repoRef.current = createDemoWorkspaceRepository();
    }
    return repoRef.current;
  }, []);

  useEffect(() => {
    const repo = getRepo();
    const loaded = repo.loadSnapshot();
    setSnapshot(loaded);
    setReferenceNow(new Date());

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

  const inStockSummaries = useMemo(
    () =>
      snapshot.deals
        .filter((deal) => deal.status === "in_stock")
        .map((deal) => summarizeDeal(deal, referenceNow, snapshot.settings)),
    [snapshot, referenceNow]
  );

  const closedDeals = useMemo(
    () => snapshot.deals.filter((deal) => deal.status !== "in_stock"),
    [snapshot]
  );

  const overviewMetrics = useMemo(
    () => calculateOverviewMetrics(inStockSummaries, snapshot.settings),
    [inStockSummaries, snapshot.settings]
  );

  const handleChangeViewMode = useCallback(
    (mode: StockViewMode) => {
      const updated = getRepo().setStockViewMode(mode);
      setSnapshot(updated);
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
    const fresh = getRepo().resetDemo();
    setSnapshot(fresh);
    setReferenceNow(new Date());
    setRevealedIds({});
    showToast("Demo sandbox reset", true);
  }, [getRepo, showToast]);

  const handleQuickAddClick = useCallback(() => {
    showToast("Quick-Add sheet arrives in Ticket 03");
  }, [showToast]);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeStockCount={inStockSummaries.length}
      onResetDemo={handleResetDemo}
      onQuickAddClick={handleQuickAddClick}
      toastMessage={toastMessage}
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
          summaries={inStockSummaries}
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
