"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateOverviewMetrics,
  calculateStorageUsedBytes,
  collectBoundEmailSuggestions,
  isClosedDeal,
  summarizeDeal,
} from "@/lib/domain/calculations";
import type { Deal, ProofFileRecord } from "@/lib/domain/types";
import {
  PRESIGN_REFRESH_MS,
  resolveProofPreviewMap,
  type WorkspaceController,
} from "@/lib/repository/workspace-adapter";
import { AppShell, type ShellTab } from "@/components/shell/AppShell";
import { InStockView } from "@/components/demo/InStockView";
import { DealDetailView } from "./DealDetailView";
import { HistoryView } from "./HistoryView";
import { MarkRefundedSheet } from "./MarkRefundedSheet";
import { MarkSoldSheet } from "./MarkSoldSheet";
import { OverviewView } from "./OverviewView";
import { QuickAddSheet } from "./QuickAddSheet";
import { RecordTradeSheet } from "./RecordTradeSheet";
import { SettingsView } from "./SettingsView";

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
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [markSoldDeal, setMarkSoldDeal] = useState<Deal | null>(null);
  const [tradeDeal, setTradeDeal] = useState<Deal | null>(null);
  const [refundDeal, setRefundDeal] = useState<Deal | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [skinPreviewUrls, setSkinPreviewUrls] = useState<
    Record<string, string>
  >({});
  const [internalNow, setInternalNow] = useState<Date>(
    () => clock ?? new Date()
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotIssuedAtRef = useRef<number>(Date.now());
  const skinUrlsIssuedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!clock) {
      setInternalNow(new Date());
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [clock]);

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

  useEffect(() => {
    if (controller.mode !== "live") return;
    let cancelled = false;
    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - skinUrlsIssuedAtRef.current < PRESIGN_REFRESH_MS) return;
      const refreshable = inStockSkinEntries.filter(
        ({ proof }) => !proof.dataUrl && Boolean(proof.storageKey)
      );
      if (refreshable.length === 0) return;
      void resolveProofPreviewMap(
        refreshable,
        controller.getProofPreviewUrl,
        { forceRefresh: true }
      ).then((next) => {
        if (!cancelled) {
          skinUrlsIssuedAtRef.current = Date.now();
          setSkinPreviewUrls(next);
        }
      });
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [controller.getProofPreviewUrl, controller.mode, inStockSkinEntries]);

  const isPreloadedUrlStale = useCallback(
    () => Date.now() - snapshotIssuedAtRef.current >= PRESIGN_REFRESH_MS,
    []
  );

  const now = clock ?? internalNow;

  const showToast = useCallback((message: string, haptic = false) => {
    if (haptic && typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(8);
    }
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        void navigator.clipboard.writeText(text);
      }
      showToast(label, true);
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

  function handleSelectTab(tab: ShellTab) {
    setSelectedDealId(null);
    setActiveTab(tab);
  }

  function handleOpenDealByCode(dealCode: string) {
    const match = snapshot.deals.find(
      (d) => d.dealCode.toLowerCase() === dealCode.toLowerCase()
    );
    if (match) setSelectedDealId(match.id);
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      activeStockCount={inStockSummaries.length}
      onQuickAddClick={() => setQuickAddOpen(true)}
      toastMessage={toastMessage}
      modeLabel={modeLabel}
      storageLabel={storageLabel}
      storageValue={storageValue}
      storageCaption={storageCaption}
      storagePercent={storagePercent}
      onResetDemo={
        controller.resetDemo
          ? () => {
              void controller.resetDemo?.().then(() => {
                setSelectedDealId(null);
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
          settings={snapshot.settings}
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
          onBack={() => setSelectedDealId(null)}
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
          isPreloadedUrlStale={isPreloadedUrlStale}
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
            setSelectedDealId(null);
            showToast(`Deleted ${code}`, true);
          }}
          onCopyText={handleCopyText}
          onNotify={showToast}
        />
      ) : (
        <>
          {activeTab === "stock" && (
            <InStockView
              summaries={inStockSummaries}
              viewMode={snapshot.preferences.stockViewMode}
              onChangeViewMode={(mode) => void controller.setStockViewMode(mode)}
              revealedIds={revealedIds}
              onToggleReveal={(id) =>
                setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
              }
              skinPreviewUrls={skinPreviewUrls}
              onOpenDeal={(id) => setSelectedDealId(id)}
              onCopyText={handleCopyText}
            />
          )}

          {activeTab === "overview" && (
            <OverviewView
              metrics={overviewMetrics}
              onGoToStock={() => handleSelectTab("stock")}
              onOpenDeal={(id) => setSelectedDealId(id)}
            />
          )}

          {activeTab === "history" && (
            <HistoryView
              closedDeals={closedDeals}
              onOpenDeal={(id) => setSelectedDealId(id)}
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
                      setSelectedDealId(null);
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
        onClose={() => setQuickAddOpen(false)}
        deals={snapshot.deals}
        settings={snapshot.settings}
        onSubmit={async (input, skinFile) => {
          const created = await controller.quickAddDeal(input, skinFile);
          setActiveTab("stock");
          setSelectedDealId(null);
          showToast(`Added ${created.dealCode}`, true);
        }}
      />

      <MarkSoldSheet
        deal={markSoldDeal}
        settings={snapshot.settings}
        onClose={() => setMarkSoldDeal(null)}
        onSubmit={async (dealId, input) => {
          const sold = await controller.markSold(dealId, input);
          setSelectedDealId(null);
          setActiveTab("history");
          showToast(`Marked ${sold.dealCode} Sold`, true);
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
          setSelectedDealId(incomingDeal.id);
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
