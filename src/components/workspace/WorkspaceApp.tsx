"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateOverviewMetrics,
  calculateRealizedProfit,
  calculateStorageUsedBytes,
  collectBoundEmailSuggestions,
  isClosedDeal,
  resolveCapitalCycleLineage,
  summarizeDeal,
} from "@/lib/domain/calculations";
import {
  buildWorkspacePageTitle,
  buildWorkspaceUrl,
  formatSoldToastMessage,
  parseWorkspaceUrlState,
} from "@/lib/domain/format";
import type { Deal, HistoryMonthKey, ProofFileRecord } from "@/lib/domain/types";
import {
  resolveProofPreviewMap,
  type WorkspaceController,
} from "@/lib/repository/workspace-adapter";
import { AppShell, type ShellTab, type ToastTone } from "@/components/shell/AppShell";
import {
  DemoWalkthroughStrip,
  isDemoWalkthroughDismissed,
  setDemoWalkthroughDismissed,
} from "@/components/demo/DemoWalkthroughStrip";
import { InStockView } from "@/components/demo/InStockView";
import { DealDetailView } from "./DealDetailView";
import { HistoryView } from "./HistoryView";
import { MarkRefundedSheet } from "./MarkRefundedSheet";
import { MarkSoldSheet } from "./MarkSoldSheet";
import { OverviewView } from "./OverviewView";
import { QuickAddSheet } from "./QuickAddSheet";
import { RecordTradeSheet } from "./RecordTradeSheet";
import { SettingsView } from "./SettingsView";
import { useVisibilityPreviewRefresh } from "./shared";

const USERNAME_REMASK_MS = 25_000;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function formatViewKey(tab: ShellTab, dealId: string | null): string {
  return `${tab}:${dealId ?? ""}`;
}

interface WorkspaceAppProps {
  controller: WorkspaceController;
  modeLabel: string;
  storageLabel: string;
  storageValue: string;
  storageCaption: string;
  storagePercent: number;
  clock?: Date;
}

export function WorkspaceApp({
  controller,
  modeLabel,
  storageLabel,
  storageValue,
  storageCaption,
  storagePercent,
  clock,
}: WorkspaceAppProps) {
  const { snapshot } = controller;
  const [activeTab, setActiveTab] = useState<ShellTab>("stock");
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [activeHistoryMonth, setActiveHistoryMonth] =
    useState<HistoryMonthKey | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddGuidedHint, setQuickAddGuidedHint] = useState<string | null>(
    null
  );
  const [walkthroughDismissed, setWalkthroughDismissed] = useState(false);
  const [markSoldDeal, setMarkSoldDeal] = useState<Deal | null>(null);
  const [tradeDeal, setTradeDeal] = useState<Deal | null>(null);
  const [refundDeal, setRefundDeal] = useState<Deal | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: ToastTone;
  } | null>(null);
  const [skinPreviewUrls, setSkinPreviewUrls] = useState<
    Record<string, string>
  >({});
  const [internalNow, setInternalNow] = useState<Date>(
    () => clock ?? new Date()
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotIssuedAtRef = useRef<number>(Date.now());
  const skinUrlsIssuedAtRef = useRef<number>(Date.now());
  const pushedDealDepthRef = useRef<number>(0);
  const stockSearchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSearchFocusRef = useRef(false);
  const viewFocusRef = useRef({
    lastKey: formatViewKey("stock", null),
    armed: false,
    pending: false,
  });

  const navigateWorkspace = useCallback(
    (
      nextTab: ShellTab,
      nextDealId: string | null,
      historyMode: "push" | "replace" = "push"
    ) => {
      if (formatViewKey(nextTab, nextDealId) !== viewFocusRef.current.lastKey) {
        viewFocusRef.current.armed = true;
      }
      setActiveTab(nextTab);
      setSelectedDealId(nextDealId);
      if (typeof window === "undefined") return;
      const nextUrl = buildWorkspaceUrl(
        window.location.pathname,
        nextTab,
        nextDealId
      );
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) return;
      if (historyMode === "replace") {
        if (!nextDealId) pushedDealDepthRef.current = 0;
        window.history.replaceState(null, "", nextUrl);
      } else {
        pushedDealDepthRef.current = nextDealId ? pushedDealDepthRef.current + 1 : 0;
        window.history.pushState(null, "", nextUrl);
      }
    },
    []
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = (fromPopState: boolean) => {
      const parsed = parseWorkspaceUrlState(window.location.search);
      if (!parsed.dealId) {
        pushedDealDepthRef.current = 0;
      } else if (pushedDealDepthRef.current > 0) {
        pushedDealDepthRef.current -= 1;
      }
      if (fromPopState) {
        viewFocusRef.current.armed = true;
      }
      setActiveTab(parsed.tab);
      setSelectedDealId(parsed.dealId);
    };
    syncFromUrl(false);
    const handlePopState = () => syncFromUrl(true);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const hasRevealedUsername = Object.values(revealedIds).some(Boolean);

  useEffect(() => {
    if (!hasRevealedUsername) return;
    let timer = setTimeout(() => {
      setRevealedIds({});
    }, USERNAME_REMASK_MS);
    const resetInactivityTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setRevealedIds({});
      }, USERNAME_REMASK_MS);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setRevealedIds({});
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pointerdown", resetInactivityTimer, { passive: true });
    window.addEventListener("keydown", resetInactivityTimer, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pointerdown", resetInactivityTimer);
      window.removeEventListener("keydown", resetInactivityTimer);
    };
  }, [hasRevealedUsername, revealedIds]);

  useEffect(() => {
    setRevealedIds({});
  }, [selectedDealId, activeTab]);

  useEffect(() => {
    if (!clock) {
      setInternalNow(new Date());
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [clock]);

  useEffect(() => {
    if (controller.mode !== "demo") return;
    setWalkthroughDismissed(isDemoWalkthroughDismissed());
  }, [controller.mode]);

  const inStockSkinEntries = useMemo(
    () =>
      snapshot.deals.flatMap((deal) => {
        if (deal.status !== "in_stock") return [];
        const skin = deal.proofFiles.find((f) => f.category === "skin_image");
        return skin ? [{ key: deal.id, proof: skin }] : [];
      }),
    [snapshot.deals]
  );

  useEffect(() => {
    snapshotIssuedAtRef.current = Date.now();
    skinUrlsIssuedAtRef.current = Date.now();
  }, [snapshot]);

  useEffect(() => {
    let cancelled = false;
    const needsClientResolve = inStockSkinEntries.some(
      ({ proof }) => !proof.dataUrl && !proof.previewUrl && Boolean(proof.storageKey)
    );
    if (!needsClientResolve) {
      setSkinPreviewUrls({});
      return;
    }

    void resolveProofPreviewMap(
      inStockSkinEntries,
      controller.getProofPreviewUrl
    ).then((next) => {
      if (!cancelled) {
        skinUrlsIssuedAtRef.current = Date.now();
        setSkinPreviewUrls(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [controller.getProofPreviewUrl, inStockSkinEntries]);

  const getPreloadedUrlIssuedAt = useCallback(
    () => snapshotIssuedAtRef.current,
    []
  );

  const now = clock ?? internalNow;

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, haptic = false, tone: ToastTone = "info") => {
      if (haptic && typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(8);
      }
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
      setToast({ message, tone });
      if (tone === "info") {
        toastTimerRef.current = setTimeout(() => setToast(null), 2600);
      }
    },
    []
  );

  const handleCopyText = useCallback(
    async (text: string, label: string): Promise<boolean> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard?.writeText
      ) {
        showToast(
          "Clipboard unavailable. Select and copy the text manually.",
          false,
          "error"
        );
        return false;
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast(label, true);
        return true;
      } catch {
        showToast(
          "Could not copy to clipboard. Check browser permissions and try again.",
          false,
          "error"
        );
        return false;
      }
    },
    [showToast]
  );

  const inStockSummaries = useMemo(
    () =>
      snapshot.deals
        .filter((d) => d.status === "in_stock")
        .map((d) => summarizeDeal(d, now, snapshot.settings)),
    [snapshot.deals, snapshot.settings, now]
  );

  const closedDeals = useMemo(
    () => snapshot.deals.filter(isClosedDeal),
    [snapshot.deals]
  );

  const overviewMetrics = useMemo(
    () =>
      calculateOverviewMetrics(
        inStockSummaries,
        snapshot.settings,
        snapshot.deals,
        now
      ),
    [inStockSummaries, snapshot.settings, snapshot.deals, now]
  );

  const boundEmailSuggestions = useMemo(
    () => collectBoundEmailSuggestions(snapshot.deals),
    [snapshot.deals]
  );

  const storageUsedBytes = useMemo(
    () => calculateStorageUsedBytes(snapshot.deals),
    [snapshot.deals]
  );

  const selectedDeal = useMemo(
    () =>
      selectedDealId
        ? snapshot.deals.find((d) => d.id === selectedDealId) ?? null
        : null,
    [selectedDealId, snapshot.deals]
  );

  useVisibilityPreviewRefresh({
    enabled: controller.mode === "live" && !selectedDeal,
    entries: inStockSkinEntries,
    issuedAtRef: skinUrlsIssuedAtRef,
    getPreviewUrl: controller.getProofPreviewUrl,
    onRefreshed: setSkinPreviewUrls,
  });

  const handleBackFromDeal = useCallback(() => {
    if (typeof window !== "undefined" && pushedDealDepthRef.current > 0) {
      window.history.go(-pushedDealDepthRef.current);
    } else {
      navigateWorkspace(activeTab, null, "replace");
    }
  }, [activeTab, navigateWorkspace]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = buildWorkspacePageTitle(
      activeTab,
      selectedDeal?.dealCode ?? null
    );
    const viewFocus = viewFocusRef.current;
    const nextViewKey = formatViewKey(activeTab, selectedDealId);
    if (viewFocus.lastKey !== nextViewKey) {
      viewFocus.lastKey = nextViewKey;
      if (viewFocus.armed) {
        viewFocus.armed = false;
        viewFocus.pending = true;
      }
    }
    if (!viewFocus.pending) return;
    if (pendingSearchFocusRef.current) {
      viewFocus.pending = false;
      return;
    }
    if (quickAddOpen || markSoldDeal || tradeDeal || refundDeal) return;
    const shell = document.getElementById("workspace-shell");
    if (shell?.inert || document.querySelector('[role="dialog"]')) return;
    viewFocus.pending = false;
    document.getElementById("workspace-main")?.focus();
  }, [
    activeTab,
    selectedDealId,
    selectedDeal?.dealCode,
    quickAddOpen,
    markSoldDeal,
    tradeDeal,
    refundDeal,
  ]);

  useEffect(() => {
    if (!pendingSearchFocusRef.current) return;
    if (activeTab === "stock" && !selectedDealId && stockSearchInputRef.current) {
      pendingSearchFocusRef.current = false;
      stockSearchInputRef.current.focus();
    }
  }, [activeTab, selectedDealId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey) {
        return;
      }
      if (isEditableElement(event.target)) return;
      if (
        typeof document !== "undefined" &&
        document.querySelector('[role="dialog"]')
      ) {
        return;
      }

      if (event.altKey) {
        const lowerKey = event.key.toLowerCase();
        if (lowerKey === "n" || event.code === "KeyN") {
          event.preventDefault();
          setQuickAddOpen(true);
          return;
        }

        if (event.key === "/" || event.code === "Slash") {
          event.preventDefault();
          if (
            activeTab === "stock" &&
            !selectedDealId &&
            stockSearchInputRef.current
          ) {
            stockSearchInputRef.current.focus();
          } else {
            pendingSearchFocusRef.current = true;
            navigateWorkspace("stock", null, "push");
          }
          return;
        }
        return;
      }

      if (event.key === "Escape" && selectedDealId) {
        event.preventDefault();
        handleBackFromDeal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, selectedDealId, navigateWorkspace, handleBackFromDeal]);

  function handleSelectTab(tab: ShellTab) {
    navigateWorkspace(tab, null, "push");
  }

  function handleOpenDeal(dealId: string) {
    navigateWorkspace(activeTab, dealId, "push");
  }

  function handleOpenDealByCode(dealCode: string) {
    const match = snapshot.deals.find(
      (d) => d.dealCode.toLowerCase() === dealCode.toLowerCase()
    );
    if (match) navigateWorkspace(activeTab, match.id, "push");
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      activeStockCount={inStockSummaries.length}
      onQuickAddClick={() => setQuickAddOpen(true)}
      toastMessage={toast?.message ?? null}
      toastTone={toast?.tone ?? "info"}
      onDismissToast={dismissToast}
      modeLabel={modeLabel}
      storageLabel={storageLabel}
      storageValue={storageValue}
      storageCaption={storageCaption}
      storagePercent={storagePercent}
      onResetDemo={
        controller.resetDemo
          ? () => {
              void controller.resetDemo?.().then(() => {
                setDemoWalkthroughDismissed(false);
                setWalkthroughDismissed(false);
                setActiveHistoryMonth(null);
                navigateWorkspace("stock", null, "replace");
                setRevealedIds({});
                showToast("Demo sandbox reset", true);
              });
            }
          : undefined
      }
    >
      {selectedDeal ? (
        <DealDetailView
          mode={controller.mode}
          deal={selectedDeal}
          lineage={resolveCapitalCycleLineage(
            snapshot.deals,
            selectedDeal.id,
            snapshot.trades ?? []
          )}
          settings={snapshot.settings}
          now={now}
          boundEmailSuggestions={boundEmailSuggestions}
          shareLinks={(snapshot.shareLinks ?? []).filter(
            (link) => link.dealId === selectedDeal.id
          )}
          isUsernameRevealed={Boolean(revealedIds[selectedDeal.id])}
          onToggleReveal={() =>
            setRevealedIds((prev) => ({
              ...prev,
              [selectedDeal.id]: !prev[selectedDeal.id],
            }))
          }
          onBack={handleBackFromDeal}
          onOpenDealByCode={handleOpenDealByCode}
          onSaveDeal={async (patch) => {
            await controller.updateDeal(selectedDeal.id, patch);
          }}
          onSaveOwnerChain={async (entries) => {
            await controller.updateOwnerChain(selectedDeal.id, entries);
          }}
          onUploadProof={async (category, file) => {
            await controller.uploadProofFile(selectedDeal.id, category, file);
          }}
          onRemoveProof={async (proofId) => {
            await controller.removeProofFile(selectedDeal.id, proofId);
            showToast("Proof file removed", true);
          }}
          onGetProofBytes={(proof: ProofFileRecord) =>
            controller.getProofDownloadBytes(selectedDeal, proof)
          }
          onGetProofPreviewUrl={controller.getProofPreviewUrl}
          getPreloadedUrlIssuedAt={getPreloadedUrlIssuedAt}
          onCreateShareLink={() => controller.createShareLink(selectedDeal.id)}
          onRevokeShareLink={async (linkId) => {
            await controller.revokeShareLink(linkId);
            showToast("24h proof link revoked", true);
          }}
          onOpenMarkSold={() => setMarkSoldDeal(selectedDeal)}
          onOpenRecordTrade={() => setTradeDeal(selectedDeal)}
          onOpenMarkRefunded={() => setRefundDeal(selectedDeal)}
          onDeleteDeal={async () => {
            const code = selectedDeal.dealCode;
            await controller.deleteDeal(selectedDeal.id);
            navigateWorkspace(activeTab, null, "replace");
            showToast(`Deleted ${code}`, true);
          }}
          onCopyText={handleCopyText}
          onNotify={showToast}
        />
      ) : (
        <>
          {controller.mode === "demo" && !walkthroughDismissed && (
            <div className="mb-4">
              <DemoWalkthroughStrip
                onTryPrivacyBoundary={() => {
                  handleOpenDealByCode("FV-012");
                  showToast(
                    "FV-012: Compare FB Caption, MM Handover & 24h Proof Link",
                    true
                  );
                }}
                onTryTradeCarryover={() => {
                  handleOpenDealByCode("FV-012");
                  showToast(
                    "FV-012: Inspect Held 2d, locked 6d & FV-008 → FV-012 Capital Cycle",
                    true
                  );
                }}
                onTryPriorRefundGuard={() => {
                  setQuickAddGuidedHint(
                    "Enter fv004_old as the Riot login username to trigger the red prior-refund pullback warning."
                  );
                  setQuickAddOpen(true);
                }}
                onDismiss={() => {
                  setDemoWalkthroughDismissed(true);
                  setWalkthroughDismissed(true);
                }}
              />
            </div>
          )}

          {activeTab === "stock" && (
            <InStockView
              mode={controller.mode}
              summaries={inStockSummaries}
              viewMode={snapshot.preferences.stockViewMode}
              onChangeViewMode={(mode) => void controller.setStockViewMode(mode)}
              revealedIds={revealedIds}
              onToggleReveal={(id) =>
                setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
              }
              skinPreviewUrls={skinPreviewUrls}
              onOpenDeal={handleOpenDeal}
              onCopyText={handleCopyText}
              onQuickAddClick={() => setQuickAddOpen(true)}
              searchInputRef={stockSearchInputRef}
            />
          )}

          {activeTab === "overview" && (
            <OverviewView
              metrics={overviewMetrics}
              onGoToStock={() => handleSelectTab("stock")}
              onOpenDeal={handleOpenDeal}
              onSelectMonth={(monthKey) => {
                setActiveHistoryMonth(monthKey);
                navigateWorkspace("history", null, "push");
              }}
            />
          )}

          {activeTab === "history" && (
            <HistoryView
              closedDeals={closedDeals}
              onOpenDeal={handleOpenDeal}
              activeMonth={activeHistoryMonth}
              onClearActiveMonth={() => setActiveHistoryMonth(null)}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              mode={controller.mode}
              snapshot={snapshot}
              storageUsedBytes={storageUsedBytes}
              onSaveSettings={(patch) => controller.updateSettings(patch)}
              onNotify={showToast}
              onResetDemo={
                controller.resetDemo
                  ? async () => {
                      await controller.resetDemo?.();
                      setDemoWalkthroughDismissed(false);
                      setWalkthroughDismissed(false);
                      setActiveHistoryMonth(null);
                      navigateWorkspace("stock", null, "replace");
                      setRevealedIds({});
                      showToast("Demo sandbox reset", true);
                    }
                  : undefined
              }
              onSignOut={controller.signOut}
            />
          )}
        </>
      )}

      <QuickAddSheet
        open={quickAddOpen}
        onClose={() => {
          setQuickAddOpen(false);
          setQuickAddGuidedHint(null);
        }}
        deals={snapshot.deals}
        settings={snapshot.settings}
        guidedHint={quickAddGuidedHint}
        onSubmit={async (input, skinFile) => {
          const created = await controller.quickAddDeal(input, skinFile);
          setQuickAddGuidedHint(null);
          navigateWorkspace("stock", null, "push");
          showToast(`Added ${created.dealCode}`, true);
        }}
      />

      <MarkSoldSheet
        deal={markSoldDeal}
        settings={snapshot.settings}
        onClose={() => setMarkSoldDeal(null)}
        onSubmit={async (dealId, input) => {
          const sold = await controller.markSold(dealId, input);
          navigateWorkspace("history", null, "push");
          showToast(
            formatSoldToastMessage(
              sold.dealCode,
              calculateRealizedProfit(sold) ?? 0
            ),
            true
          );
        }}
      />

      <RecordTradeSheet
        outgoingDeal={tradeDeal}
        deals={snapshot.deals}
        settings={snapshot.settings}
        onClose={() => setTradeDeal(null)}
        onSubmit={async (outgoingId, input, skinFile) => {
          const { incomingDeal } = await controller.recordTrade(
            outgoingId,
            input,
            skinFile
          );
          navigateWorkspace(activeTab, incomingDeal.id, "replace");
          showToast(`Traded into ${incomingDeal.dealCode}`, true);
        }}
      />

      <MarkRefundedSheet
        deal={refundDeal}
        onClose={() => setRefundDeal(null)}
        onSubmit={async (dealId, input) => {
          if (refundDeal?.status === "refunded") {
            const updated = await controller.updateRefundRecovery(dealId, input);
            showToast(`Updated ${updated.dealCode} recovery`, true);
          } else {
            const refunded = await controller.markRefunded(dealId, input);
            showToast(`Marked ${refunded.dealCode} Refunded`, true);
          }
        }}
      />
    </AppShell>
  );
}
