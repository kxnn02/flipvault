"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  calculateAging,
  calculateMissingSetup,
  calculateProjectedProfit,
  calculateRealizedProfit,
  calculateSellFees,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { generateDemoProofPng } from "@/lib/domain/demo-artwork";
import {
  assertHttpsUrl,
  formatPhp,
  formatSignedPhp,
  maskUsername,
  normalizeFbProfileUrl,
  parseWholePhp,
  safeExternalHref,
} from "@/lib/domain/format";
import {
  validateDealDetailsForm,
  type DealDetailsErrors,
  type DealDetailsField,
} from "@/lib/domain/form-validation";
import {
  formatBytes,
  validateProofUpload,
} from "@/lib/domain/storage-validation";
import {
  buildFbCaption,
  buildMmHandover,
  buildProofSummaryTxt,
} from "@/lib/domain/templates";
import {
  VALORANT_RANKS,
  type CapitalCycleLineage,
  type CapitalCycleTradeTransition,
  type Deal,
  type DealStatus,
  type OwnerChainEntry,
  type ProofCategory,
  type ProofFileRecord,
  type ShareLinkRecord,
  type UpdateDealInput,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { createStoreZip } from "@/lib/domain/zip";
import {
  PRESIGN_REFRESH_MS,
  resolveProofPreviewMap,
} from "@/lib/repository/workspace-adapter";
import { type ToastTone } from "@/components/shell/AppShell";
import { AgingPill } from "@/components/demo/AgingPill";
import { MaskedUsernameButton } from "@/components/demo/MaskedUsernameButton";
import {
  BANNER_CLASS,
  CATEGORY_LABELS,
  FlagToggleStrip,
  triggerBlobDownload,
  useDialogFocus,
  useVisibilityPreviewRefresh,
} from "./shared";
import { JargonTooltip } from "./JargonTooltip";

interface DealDetailViewProps {
  mode: "demo" | "live";
  deal: Deal;
  lineage?: CapitalCycleLineage;
  settings: WorkspaceSettings;
  now?: Date;
  boundEmailSuggestions: string[];
  shareLinks: ShareLinkRecord[];
  isUsernameRevealed: boolean;
  onToggleReveal: () => void;
  onBack: () => void;
  onOpenDealByCode: (dealCode: string) => void;
  onSaveDeal: (patch: UpdateDealInput) => Promise<void>;
  onSaveOwnerChain: (entries: OwnerChainEntry[]) => Promise<void>;
  onUploadProof: (category: ProofCategory, file: File) => Promise<void>;
  onRemoveProof: (proofId: string) => Promise<void>;
  onGetProofBytes: (proof: ProofFileRecord) => Promise<Uint8Array>;
  onGetProofPreviewUrl: (proof: ProofFileRecord) => Promise<string | null>;
  getPreloadedUrlIssuedAt?: () => number;
  onCreateShareLink: () => Promise<ShareLinkRecord>;
  onRevokeShareLink: (linkId: string) => Promise<void>;
  onOpenMarkSold: () => void;
  onOpenRecordTrade: () => void;
  onOpenMarkRefunded: () => void;
  onDeleteDeal: () => Promise<void>;
  onCopyText: (text: string, label: string) => void | Promise<void>;
  onNotify: (message: string, haptic?: boolean, tone?: ToastTone) => void;
}

const LINEAGE_STATUS_META: Record<
  DealStatus,
  { label: string; bg: string; color: string }
> = {
  in_stock: {
    label: "In Stock",
    bg: "var(--fv-green-soft)",
    color: "var(--fv-green)",
  },
  sold: {
    label: "Sold",
    bg: "var(--fv-green-soft)",
    color: "var(--fv-green)",
  },
  traded: {
    label: "Traded",
    bg: "var(--fv-amber-soft)",
    color: "var(--fv-amber)",
  },
  refunded: {
    label: "Refunded",
    bg: "var(--fv-red-soft)",
    color: "var(--fv-red)",
  },
};

function formatTradeTransitionSummary(
  transition: CapitalCycleTradeTransition
): string {
  const parts: string[] = [];
  if (
    transition.cashDirection === "you_added" &&
    transition.cashAmount !== null
  ) {
    parts.push(`You added ${formatPhp(transition.cashAmount)}`);
  } else if (
    transition.cashDirection === "they_added" &&
    transition.cashAmount !== null
  ) {
    parts.push(`They added ${formatPhp(transition.cashAmount)}`);
  } else if (transition.cashDirection === "straight") {
    parts.push("Straight trade");
  }

  if (transition.tradeFees !== null && transition.tradeFees > 0) {
    parts.push(`Fees ${formatPhp(transition.tradeFees)}`);
  }

  if (transition.realizedSurplus > 0) {
    parts.push(`Surplus ${formatSignedPhp(transition.realizedSurplus)}`);
  }

  if (parts.length > 0) {
    return parts.join(" · ");
  }
  return transition.tradeNote?.trim() || "Traded";
}

export function ProofPreviewModal({
  preview,
  onClose,
}: {
  preview: { url: string; displayName: string };
  onClose: () => void;
}) {
  const previewTitleId = useId();
  const previewDialogRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(true, previewDialogRef, onClose);

  return (
    <div
      ref={previewDialogRef}
      tabIndex={-1}
      data-testid="proof-preview-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={previewTitleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 outline-none overscroll-contain"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[90dvh] w-full flex flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between gap-3 text-white">
          <span id={previewTitleId} className="text-xs font-semibold truncate">
            {preview.displayName}
          </span>
          <button
            type="button"
            aria-label="Close proof preview"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center shrink-0 fv-press"
          >
            <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
        <img
          src={preview.url}
          alt={preview.displayName}
          className="max-h-[80dvh] max-w-full rounded-xl object-contain fv-proof-outline"
        />
      </div>
    </div>
  );
}

export function DealDetailView({
  mode,
  deal,
  lineage,
  settings,
  now: sharedNow,
  boundEmailSuggestions,
  shareLinks,
  isUsernameRevealed,
  onToggleReveal,
  onBack,
  onOpenDealByCode,
  onSaveDeal,
  onSaveOwnerChain,
  onUploadProof,
  onRemoveProof,
  onGetProofBytes,
  onGetProofPreviewUrl,
  getPreloadedUrlIssuedAt,
  onCreateShareLink,
  onRevokeShareLink,
  onOpenMarkSold,
  onOpenRecordTrade,
  onOpenMarkRefunded,
  onDeleteDeal,
  onCopyText,
  onNotify,
}: DealDetailViewProps) {
  const [boundEmail, setBoundEmail] = useState(deal.boundEmail);
  const [loginUsername, setLoginUsername] = useState(deal.loginUsername);
  const [buyPrice, setBuyPrice] = useState(String(deal.buyPrice));
  const [mmFeeBuy, setMmFeeBuy] = useState(String(deal.mmFeeBuy));
  const [transferFeeOut, setTransferFeeOut] = useState(
    String(deal.transferFeeOut)
  );
  const [transferFeeIn, setTransferFeeIn] = useState(
    String(deal.transferFeeIn)
  );
  const [actualSellPrice, setActualSellPrice] = useState(
    deal.actualSellPrice !== null ? String(deal.actualSellPrice) : ""
  );
  const [mmFeeSell, setMmFeeSell] = useState(String(deal.mmFeeSell));
  const [showCostEditor, setShowCostEditor] = useState(false);
  const [usernameUnlocked, setUsernameUnlocked] = useState(false);
  const [currentRank, setCurrentRank] = useState(deal.currentRank);
  const [peakRank, setPeakRank] = useState(deal.peakRank);
  const [targetSellPrice, setTargetSellPrice] = useState(
    String(deal.targetSellPrice)
  );
  const [otherFees, setOtherFees] = useState(String(deal.otherFees));
  const [highlightNote, setHighlightNote] = useState(deal.highlightNote);
  const [driveBackupUrl, setDriveBackupUrl] = useState(
    deal.driveBackupUrl ?? ""
  );
  const [flags, setFlags] = useState<VerificationFlags>(deal.flags);
  const [savingDetails, setSavingDetails] = useState(false);
  const [showDetailsSection, setShowDetailsSection] = useState(false);
  const [showOwnerChainSection, setShowOwnerChainSection] = useState(false);
  const [showProofVaultSection, setShowProofVaultSection] = useState(false);
  const [detailsErrors, setDetailsErrors] = useState<DealDetailsErrors>({});
  const [ownerFbUrlError, setOwnerFbUrlError] = useState<string | null>(null);
  const [fallbackNow] = useState<Date>(() => new Date());
  const boundEmailInputRef = useRef<HTMLInputElement | null>(null);
  const driveBackupUrlInputRef = useRef<HTMLInputElement | null>(null);
  const loginUsernameInputRef = useRef<HTMLInputElement | null>(null);
  const ownerFbUrlInputRef = useRef<HTMLInputElement | null>(null);
  const acquisitionMmUrlInputRef = useRef<HTMLInputElement | null>(null);
  const pendingDetailErrorFocusRef = useRef<DealDetailsField | null>(null);

  // Owner chain editor state
  const [ownerEntries, setOwnerEntries] = useState<OwnerChainEntry[]>(
    deal.ownerChain
  );
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [newOwnerName, setNewOwnerName] = useState("");
  const [newOwnerFbUrl, setNewOwnerFbUrl] = useState("");
  const [newOwnerNote, setNewOwnerNote] = useState("");
  const [acquisitionMmUrl, setAcquisitionMmUrl] = useState(
    deal.acquisitionMmFbUrl
  );
  const [acquisitionMmError, setAcquisitionMmError] = useState<string | null>(
    null
  );
  const [savingAcquisitionMm, setSavingAcquisitionMm] = useState(false);

  // Proof upload state
  const [proofCategory, setProofCategory] =
    useState<ProofCategory>("skin_image");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const lastResolvedAtRef = useRef<number>(Date.now());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRemoveOwnerId, setConfirmRemoveOwnerId] = useState<string | null>(
    null
  );
  const [confirmRemoveProofId, setConfirmRemoveProofId] = useState<string | null>(
    null
  );
  const [confirmRevokeLinkId, setConfirmRevokeLinkId] = useState<string | null>(
    null
  );
  const [busyHandover, setBusyHandover] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [activePreview, setActivePreview] = useState<{
    url: string;
    displayName: string;
  } | null>(null);

  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      typeof navigator.share !== "function" ||
      typeof navigator.canShare !== "function" ||
      typeof File === "undefined"
    ) {
      return;
    }
    try {
      const probe = new File([new Uint8Array([1])], "probe.png", {
        type: "image/png",
      });
      setCanNativeShare(navigator.canShare({ files: [probe] }));
    } catch {
      setCanNativeShare(false);
    }
  }, []);

  useEffect(() => {
    const target = pendingDetailErrorFocusRef.current;
    if (!target) return;
    const el =
      target === "boundEmail"
        ? boundEmailInputRef.current
        : target === "driveBackupUrl"
          ? driveBackupUrlInputRef.current
          : loginUsernameInputRef.current;
    if (el) {
      pendingDetailErrorFocusRef.current = null;
      el.focus();
    }
  }, [detailsErrors, showCostEditor, usernameUnlocked]);

  const syncedDealIdRef = useRef(deal.id);

  useEffect(() => {
    if (syncedDealIdRef.current === deal.id) return;
    syncedDealIdRef.current = deal.id;
    setBoundEmail(deal.boundEmail);
    setLoginUsername(deal.loginUsername);
    setBuyPrice(String(deal.buyPrice));
    setMmFeeBuy(String(deal.mmFeeBuy));
    setTransferFeeOut(String(deal.transferFeeOut));
    setTransferFeeIn(String(deal.transferFeeIn));
    setActualSellPrice(
      deal.actualSellPrice !== null ? String(deal.actualSellPrice) : ""
    );
    setMmFeeSell(String(deal.mmFeeSell));
    setShowCostEditor(false);
    setUsernameUnlocked(false);
    setShowDetailsSection(false);
    setShowOwnerChainSection(false);
    setShowProofVaultSection(false);
    setDetailsErrors({});
    setOwnerFbUrlError(null);
    setCurrentRank(deal.currentRank);
    setPeakRank(deal.peakRank);
    setTargetSellPrice(String(deal.targetSellPrice));
    setOtherFees(String(deal.otherFees));
    setHighlightNote(deal.highlightNote);
    setDriveBackupUrl(deal.driveBackupUrl ?? "");
    setFlags(deal.flags);
    setOwnerEntries(deal.ownerChain);
    setEditingOwnerId(null);
    setNewOwnerName("");
    setNewOwnerFbUrl("");
    setNewOwnerNote("");
    setAcquisitionMmUrl(deal.acquisitionMmFbUrl);
    setAcquisitionMmError(null);
    setConfirmDelete(false);
    setConfirmRemoveOwnerId(null);
    setConfirmRemoveProofId(null);
  }, [deal]);

  useEffect(() => {
    setOwnerEntries(deal.ownerChain);
  }, [deal.ownerChain]);

  useEffect(() => {
    setAcquisitionMmUrl(deal.acquisitionMmFbUrl);
  }, [deal.acquisitionMmFbUrl]);

  useEffect(() => {
    if (!usernameUnlocked) return;
    const timer = setTimeout(() => {
      setUsernameUnlocked(false);
    }, 25_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setUsernameUnlocked(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [usernameUnlocked, loginUsername]);

  const proofEntries = useMemo(
    () => deal.proofFiles.map((proof) => ({ key: proof.id, proof })),
    [deal.proofFiles]
  );

  useEffect(() => {
    let cancelled = false;
    const preloadedAt = getPreloadedUrlIssuedAt?.() ?? Date.now();
    const hasPreloaded = proofEntries.some(
      ({ proof }) => !proof.dataUrl && Boolean(proof.previewUrl)
    );
    const forceRefresh =
      hasPreloaded && Date.now() - preloadedAt >= PRESIGN_REFRESH_MS;
    void resolveProofPreviewMap(proofEntries, onGetProofPreviewUrl, {
      forceRefresh,
    }).then((next) => {
      if (!cancelled) {
        // Anchor timestamp to when preloaded URLs were issued so visibilitychange refreshes at 12m total age
        lastResolvedAtRef.current =
          !forceRefresh && hasPreloaded ? preloadedAt : Date.now();
        setPreviewUrls(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [getPreloadedUrlIssuedAt, onGetProofPreviewUrl, proofEntries]);

  const handleRefreshedPreviews = useCallback(
    (refreshed: Record<string, string>) => {
      setPreviewUrls((prev) => ({ ...prev, ...refreshed }));
    },
    []
  );

  useVisibilityPreviewRefresh({
    enabled: mode === "live",
    entries: proofEntries,
    issuedAtRef: lastResolvedAtRef,
    getPreviewUrl: onGetProofPreviewUrl,
    onRefreshed: handleRefreshedPreviews,
  });

  const now = sharedNow ?? fallbackNow;
  const aging = calculateAging(deal, now, settings);
  const missingSetup = calculateMissingSetup(deal);
  const parsedDriveHref = safeExternalHref(driveBackupUrl);
  const safeDriveHref = parsedDriveHref?.startsWith("https://")
    ? parsedDriveHref
    : null;

  const draftBuyPrice = parseWholePhp(buyPrice);
  const draftMmFeeBuy = parseWholePhp(mmFeeBuy);
  const draftTransferFeeOut = parseWholePhp(transferFeeOut);
  const draftTransferFeeIn = parseWholePhp(transferFeeIn);
  const draftTargetSellPrice = parseWholePhp(targetSellPrice);
  const draftOtherFees = parseWholePhp(otherFees);
  const draftActualSellPrice =
    deal.status === "sold"
      ? parseWholePhp(actualSellPrice)
      : deal.actualSellPrice;
  const draftMmFeeSell =
    deal.status === "sold" ? parseWholePhp(mmFeeSell) : deal.mmFeeSell;

  const isPricingDirty =
    draftBuyPrice !== deal.buyPrice ||
    draftMmFeeBuy !== deal.mmFeeBuy ||
    draftTransferFeeOut !== deal.transferFeeOut ||
    draftTransferFeeIn !== deal.transferFeeIn ||
    draftTargetSellPrice !== deal.targetSellPrice ||
    draftOtherFees !== deal.otherFees ||
    (deal.status === "sold" &&
      (draftActualSellPrice !== (deal.actualSellPrice ?? 0) ||
        draftMmFeeSell !== deal.mmFeeSell));

  const previewDeal: Deal = isPricingDirty
    ? {
        ...deal,
        buyPrice: draftBuyPrice,
        mmFeeBuy: draftMmFeeBuy,
        transferFeeOut: draftTransferFeeOut,
        transferFeeIn: draftTransferFeeIn,
        targetSellPrice: draftTargetSellPrice,
        otherFees: draftOtherFees,
        actualSellPrice: draftActualSellPrice,
        mmFeeSell: draftMmFeeSell,
      }
    : deal;

  const totalCost = calculateTotalCost(previewDeal);
  const sellFees = calculateSellFees(previewDeal);
  const projectedProfit = calculateProjectedProfit(previewDeal);
  const realizedProfit = calculateRealizedProfit(previewDeal);
  const quickPickEmails = boundEmailSuggestions.slice(0, 4);
  const skinProof = deal.proofFiles.find((f) => f.category === "skin_image");
  const heroImageUrl = skinProof ? previewUrls[skinProof.id] : undefined;

  const activeShareLink = shareLinks.find(
    (link) => !link.revokedAt && new Date(link.expiresAt) > now
  );

  const isDetailsDirty =
    isPricingDirty ||
    boundEmail.trim() !== deal.boundEmail ||
    loginUsername.trim() !== deal.loginUsername ||
    currentRank !== deal.currentRank ||
    peakRank !== deal.peakRank ||
    highlightNote.trim() !== deal.highlightNote ||
    driveBackupUrl.trim() !== (deal.driveBackupUrl ?? "") ||
    flags.wtr !== deal.flags.wtr ||
    flags.receipts !== deal.flags.receipts ||
    flags.cleanPremier !== deal.flags.cleanPremier;

  async function handleSaveDetails(event: React.FormEvent) {
    event.preventDefault();
    const trimmedUsername = loginUsername.trim();
    const trimmedEmail = boundEmail.trim();
    const { errors: nextErrors, firstInvalid, validatedDriveUrl } =
      validateDealDetailsForm({
        loginUsername,
        boundEmail,
        driveBackupUrl,
      });

    if (firstInvalid) {
      pendingDetailErrorFocusRef.current = firstInvalid;
      setDetailsErrors(nextErrors);
      if (nextErrors.loginUsername) {
        setShowCostEditor(true);
        setUsernameUnlocked(true);
      }
      return;
    }

    pendingDetailErrorFocusRef.current = null;
    setDetailsErrors({});
    setSavingDetails(true);
    try {
      const patch: UpdateDealInput = {
        boundEmail: trimmedEmail,
        currentRank,
        peakRank,
        buyPrice: draftBuyPrice,
        mmFeeBuy: draftMmFeeBuy,
        transferFeeOut: draftTransferFeeOut,
        transferFeeIn: draftTransferFeeIn,
        targetSellPrice: draftTargetSellPrice,
        otherFees: draftOtherFees,
        highlightNote: highlightNote.trim(),
        driveBackupUrl: validatedDriveUrl,
        flags,
      };
      if (trimmedUsername !== deal.loginUsername) {
        patch.loginUsername = trimmedUsername;
      }
      if (deal.status === "sold") {
        patch.actualSellPrice = draftActualSellPrice ?? 0;
        patch.mmFeeSell = draftMmFeeSell;
      }
      await onSaveDeal(patch);
      setBoundEmail(patch.boundEmail ?? "");
      setLoginUsername(trimmedUsername);
      setHighlightNote(patch.highlightNote ?? "");
      setDriveBackupUrl(patch.driveBackupUrl ?? "");
      setShowCostEditor(false);
      setUsernameUnlocked(false);
      onNotify("Deal details saved", true);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not save deal details. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setSavingDetails(false);
    }
  }

  async function saveOwnerEntries(
    next: OwnerChainEntry[],
    successMsg: string
  ) {
    const previous = ownerEntries;
    setOwnerEntries(next);
    try {
      await onSaveOwnerChain(next);
      onNotify(successMsg, true);
    } catch (error) {
      setOwnerEntries(previous);
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not save owner chain. Check your connection and try again.",
        false,
        "error"
      );
    }
  }

  async function handleAddOwner(event: React.FormEvent) {
    event.preventDefault();
    let validatedUrl: string;
    try {
      validatedUrl = assertHttpsUrl(newOwnerFbUrl, "Facebook profile URL");
    } catch (error) {
      setOwnerFbUrlError(
        error instanceof Error
          ? error.message
          : "Facebook profile URL must be a valid https:// URL."
      );
      ownerFbUrlInputRef.current?.focus();
      return;
    }
    setOwnerFbUrlError(null);
    const next: OwnerChainEntry[] = editingOwnerId
      ? ownerEntries.map((entry) =>
          entry.id === editingOwnerId
            ? {
                ...entry,
                ownerName: newOwnerName.trim(),
                fbProfileUrl: validatedUrl,
                note: newOwnerNote.trim() || undefined,
              }
            : entry
        )
      : [
          ...ownerEntries,
          {
            id: `own-${Date.now().toString(36)}`,
            position: ownerEntries.length + 1,
            ownerName: newOwnerName.trim(),
            fbProfileUrl: validatedUrl,
            note: newOwnerNote.trim() || undefined,
          },
        ];
    setEditingOwnerId(null);
    setNewOwnerName("");
    setNewOwnerFbUrl("");
    setNewOwnerNote("");
    await saveOwnerEntries(next, "Owner chain updated");
  }

  async function handleMoveOwner(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= ownerEntries.length) return;
    const copy = [...ownerEntries];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    const reindexed = copy.map((entry, idx) => ({ ...entry, position: idx + 1 }));
    await saveOwnerEntries(reindexed, "Owner order updated");
  }

  async function handleRemoveOwner(id: string) {
    const filtered = ownerEntries
      .filter((entry) => entry.id !== id)
      .map((entry, idx) => ({ ...entry, position: idx + 1 }));
    await saveOwnerEntries(filtered, "Owner removed");
  }

  async function persistAcquisitionMmUrl(
    nextUrl: string,
    successMessage: string
  ) {
    setSavingAcquisitionMm(true);
    setAcquisitionMmError(null);
    try {
      await onSaveDeal({ acquisitionMmFbUrl: nextUrl });
      setAcquisitionMmUrl(nextUrl);
      onNotify(successMessage, true);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not save acquisition middleman. Check your connection and try again.";
      setAcquisitionMmError(message);
      onNotify(message, false, "error");
    } finally {
      setSavingAcquisitionMm(false);
    }
  }

  const savedAcquisitionMmHref = safeExternalHref(deal.acquisitionMmFbUrl);
  const normalizedAcquisitionMmUrl = normalizeFbProfileUrl(
    deal.acquisitionMmFbUrl
  );

  async function handleToggleAcquisitionMmChip(
    name: string,
    fbProfileUrl: string
  ) {
    const isCurrentlySelected =
      Boolean(normalizedAcquisitionMmUrl) &&
      normalizedAcquisitionMmUrl === normalizeFbProfileUrl(fbProfileUrl);
    if (isCurrentlySelected) {
      await persistAcquisitionMmUrl("", "Acquisition middleman cleared");
      return;
    }
    await persistAcquisitionMmUrl(
      fbProfileUrl,
      `Acquisition middleman set to ${name}`
    );
  }

  async function handleSaveAcquisitionMmUrl(event: React.FormEvent) {
    event.preventDefault();
    let validatedUrl: string;
    try {
      validatedUrl = assertHttpsUrl(
        acquisitionMmUrl,
        "Acquisition Middleman FB URL",
        { allowEmpty: true }
      );
    } catch (error) {
      setAcquisitionMmError(
        error instanceof Error
          ? error.message
          : "Acquisition Middleman FB URL must be a valid https:// URL."
      );
      acquisitionMmUrlInputRef.current?.focus();
      return;
    }
    await persistAcquisitionMmUrl(
      validatedUrl,
      validatedUrl
        ? "Acquisition middleman saved"
        : "Acquisition middleman cleared"
    );
  }

  async function handleClearAcquisitionMm() {
    if (!deal.acquisitionMmFbUrl && !acquisitionMmUrl.trim()) return;
    if (!deal.acquisitionMmFbUrl) {
      setAcquisitionMmUrl("");
      setAcquisitionMmError(null);
      return;
    }
    await persistAcquisitionMmUrl("", "Acquisition middleman cleared");
  }

  async function handleProofFileSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const check = validateProofUpload({
      mimeType: file.type,
      fileSizeBytes: file.size,
    });
    if (!check.ok) {
      onNotify(check.error, false, "error");
      return;
    }
    setUploadingProof(true);
    try {
      await onUploadProof(proofCategory, file);
      onNotify(`Uploaded ${file.name}`, true);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not upload proof. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSavePng() {
    if (!skinProof && mode === "live") {
      onNotify("Upload a Canva skin image first.", false, "error");
      return;
    }
    setBusyHandover("png");
    try {
      const bytes = skinProof
        ? await onGetProofBytes(skinProof)
        : await generateDemoProofPng(deal);
      const ext = skinProof?.displayName.split(".").pop() || "png";
      triggerBlobDownload(
        `${deal.dealCode}_skin.${ext}`,
        new Uint8Array(bytes),
        skinProof?.mimeType || "image/png"
      );
      onNotify(`Saved ${deal.dealCode} PNG`, true);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not save PNG. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setBusyHandover(null);
    }
  }

  async function handleDownloadZip() {
    setBusyHandover("zip");
    try {
      const entries: Array<{ name: string; data: Uint8Array }> = [
        {
          name: "summary.txt",
          data: new TextEncoder().encode(buildProofSummaryTxt(deal)),
        },
      ];
      if (deal.proofFiles.length === 0) {
        if (mode === "demo") {
          entries.push({
            name: `${deal.dealCode}_showcase.png`,
            data: await generateDemoProofPng(deal),
          });
        }
      } else {
        for (const proof of deal.proofFiles) {
          const bytes = await onGetProofBytes(proof);
          entries.push({ name: proof.displayName, data: bytes });
        }
      }
      const zipBytes = createStoreZip(entries);
      triggerBlobDownload(
        `${deal.dealCode}_proof.zip`,
        new Uint8Array(zipBytes),
        "application/zip"
      );
      onNotify(`Downloaded ${deal.dealCode}_proof.zip`, true);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not build ZIP pack. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setBusyHandover(null);
    }
  }

  async function handleShareProofs() {
    if (
      typeof navigator === "undefined" ||
      typeof navigator.share !== "function" ||
      typeof navigator.canShare !== "function"
    ) {
      onNotify(
        "Native file sharing is unavailable on this browser. Use ZIP pack instead.",
        false,
        "error"
      );
      return;
    }
    if (deal.proofFiles.length === 0 && mode === "live") {
      onNotify("Upload proof files first.", false, "error");
      return;
    }
    setBusyHandover("share");
    try {
      const files: File[] = [];
      if (deal.proofFiles.length === 0) {
        const bytes = await generateDemoProofPng(deal);
        const safeCopy = new Uint8Array(bytes.byteLength);
        safeCopy.set(bytes);
        files.push(
          new File([safeCopy], `${deal.dealCode}_showcase.png`, {
            type: "image/png",
          })
        );
      } else {
        for (const proof of deal.proofFiles) {
          const bytes = await onGetProofBytes(proof);
          const safeCopy = new Uint8Array(bytes.byteLength);
          safeCopy.set(bytes);
          files.push(
            new File([safeCopy], proof.displayName, { type: proof.mimeType })
          );
        }
      }

      if (!navigator.canShare({ files })) {
        onNotify(
          "This browser cannot share these proof files. Use ZIP pack instead.",
          false,
          "error"
        );
        return;
      }
      await navigator.share({
        title: `${deal.dealCode} Proof Pack`,
        files,
      });
      onNotify(`Shared ${files.length} proof file${files.length === 1 ? "" : "s"}`, true);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        onNotify("Share cancelled");
      } else {
        onNotify(
          error instanceof Error
            ? error.message
            : "Could not share proof files. Try again or download the ZIP pack instead.",
          false,
          "error"
        );
      }
    } finally {
      setBusyHandover(null);
    }
  }

  async function handleCreate24hLink() {
    setBusyHandover("link");
    try {
      const link = await onCreateShareLink();
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/p/${link.token}`
          : `/p/${link.token}`;
      await onCopyText(shareUrl, `24h proof link copied (${deal.dealCode})`);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not create proof link. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setBusyHandover(null);
    }
  }

  return (
    <div data-testid={`deal-detail-${deal.dealCode}`} className="space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <span
            className="text-xs font-bold px-3 py-1 rounded-full fv-subtle fv-mono"
            translate="no"
          >
            {deal.dealCode}
          </span>
          <span
            className="text-xs font-semibold px-3 py-1 rounded-full capitalize"
            style={
              deal.status === "in_stock"
                ? {
                    backgroundColor: "var(--fv-accent-bg)",
                    color: "var(--fv-accent-fg)",
                  }
                : deal.status === "sold"
                  ? {
                      backgroundColor: "var(--fv-green-soft)",
                      color: "var(--fv-green)",
                    }
                  : deal.status === "refunded"
                    ? {
                        backgroundColor: "var(--fv-red-soft)",
                        color: "var(--fv-red)",
                      }
                    : {
                        backgroundColor: "var(--fv-subtle)",
                        color: "var(--fv-fg)",
                      }
            }
          >
            {deal.status.replace("_", " ")}
          </span>
        </div>
      </div>

      {/* DICE Full-Bleed Skin Hero */}
      <section className="rounded-2xl fv-surface overflow-hidden">
        <div
          className={`relative min-h-56 sm:min-h-64 w-full ${BANNER_CLASS[deal.bannerVariant]} p-5 flex flex-col justify-between gap-4 overflow-hidden`}
        >
          {heroImageUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
              <img
                src={heroImageUrl}
                alt={`${deal.dealCode} skin showcase`}
                className="absolute inset-0 w-full h-full object-cover fv-proof-outline"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/35"
                aria-hidden="true"
              />
            </>
          )}

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-full fv-rank-pill max-w-full break-words">
              {deal.currentRank}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {deal.status === "in_stock" && <AgingPill aging={aging} onArtwork />}
              <button
                type="button"
                onClick={() => void handleSavePng()}
                disabled={busyHandover === "png"}
                aria-busy={busyHandover === "png"}
                className="min-h-[44px] px-3.5 rounded-full fv-glass-pill text-xs font-semibold inline-flex items-center gap-1.5 fv-press disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busyHandover === "png" ? (
                  <Loader2
                    className="w-3.5 h-3.5 motion-safe:animate-spin"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                ) : (
                  <Download
                    className="w-3.5 h-3.5"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                )}
                <span>{busyHandover === "png" ? "Saving…" : "Save PNG"}</span>
              </button>
            </div>
          </div>

          <div className="relative z-10 min-w-0">
            <div className="text-xs text-white/80 font-medium">
              Peak {deal.peakRank}
              {deal.tradedFromCode && ` · Traded from ${deal.tradedFromCode}`}
              {deal.tradedToCode && ` · Traded into ${deal.tradedToCode}`}
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight mt-0.5 break-words">
              {deal.highlightNote.trim() || `${deal.dealCode} · ${deal.currentRank}`}
            </h1>
          </div>
        </div>

        {/* Handover Action Bar: Public-Safe vs Private Credentials */}
        <div className="p-4 border-t fv-divider grid grid-cols-1 sm:grid-cols-[3fr_1.15fr] gap-3">
          <div
            data-testid="handover-public-group"
            className="space-y-2"
          >
            <div className="px-1 text-xs font-semibold fv-muted">
              Public · Safe to share
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: "fb",
                  label: "FB post",
                  Icon: Copy,
                  onClick: () =>
                    void onCopyText(
                      buildFbCaption(deal),
                      `Copied FB caption for ${deal.dealCode}`
                    ),
                },
                {
                  id: "zip",
                  label: "ZIP pack",
                  busyLabel: "Building…",
                  Icon: FileArchive,
                  onClick: () => void handleDownloadZip(),
                },
                {
                  id: "link",
                  label: "24h link",
                  busyLabel: "Creating…",
                  Icon: Link2,
                  onClick: () => void handleCreate24hLink(),
                },
              ].map(({ id, label, busyLabel, Icon, onClick }) => {
                const isBusy = busyHandover === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={onClick}
                    disabled={busyHandover !== null}
                    aria-busy={isBusy}
                    className="min-h-[64px] rounded-xl fv-press flex flex-col items-center justify-center gap-1.5 p-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="w-11 h-11 rounded-full fv-subtle flex items-center justify-center">
                      {isBusy ? (
                        <Loader2
                          className="w-4 h-4 motion-safe:animate-spin"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      ) : (
                        <Icon
                          className="w-4 h-4"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="text-xs font-semibold">
                      {isBusy && busyLabel ? busyLabel : label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            data-testid="handover-private-group"
            className="rounded-xl p-2.5 flex flex-col justify-between gap-2"
            style={{
              backgroundColor: "var(--fv-amber-soft)",
              color: "var(--fv-amber)",
            }}
          >
            <div className="px-1 flex items-center gap-1.5 text-xs font-bold">
              <Lock
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Private · Credentials</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const configuredOwnerUrl = settings.currentOwnerFbUrl.trim();
                void onCopyText(
                  buildMmHandover(deal, configuredOwnerUrl),
                  configuredOwnerUrl
                    ? `Copied MM Handover for ${deal.dealCode}`
                    : `Copied MM Handover for ${deal.dealCode} — set Current Owner FB URL in Settings to auto-append your profile link`
                );
              }}
              disabled={busyHandover !== null}
              className="w-full min-h-[56px] sm:min-h-[64px] rounded-xl fv-press flex sm:flex-col items-center justify-center gap-2 sm:gap-1.5 p-2 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                color: "var(--fv-amber)",
              }}
            >
              <span
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border"
                style={{
                  borderColor: "currentColor",
                }}
              >
                <FileText
                  className="w-4 h-4"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </span>
              <span className="text-xs font-bold">MM text</span>
            </button>
          </div>
        </div>

        {canNativeShare && (
          <div className="px-4 pb-4">
            <button
              type="button"
              data-testid="share-proofs-button"
              onClick={() => void handleShareProofs()}
              disabled={busyHandover !== null}
              className="w-full min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-2 fv-press disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
              <span>
                {busyHandover === "share"
                  ? "Preparing proofs…"
                  : "Share proofs (untouched files)"}
              </span>
            </button>
          </div>
        )}

        {activeShareLink && (
          <div
            data-testid="active-share-link-bar"
            className="px-4 py-3 border-t fv-divider flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <span className="font-semibold">Active 24h link:</span>{" "}
              <span className="fv-mono fv-muted">
                /p/{activeShareLink.token}
              </span>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              <a
                href={`/p/${activeShareLink.token}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-3 rounded-full fv-btn-secondary inline-flex items-center gap-1 font-semibold"
              >
                <span>Open</span>
                <ExternalLink
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </a>
              {confirmRevokeLinkId === activeShareLink.id ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRevokeLinkId(null);
                      void onRevokeShareLink(activeShareLink.id);
                    }}
                    className="min-h-[44px] px-3.5 rounded-full text-xs font-bold fv-press"
                    style={{
                      backgroundColor: "var(--fv-red)",
                      color: "var(--fv-danger-fg)",
                    }}
                  >
                    Confirm revoke
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeLinkId(null)}
                    className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold fv-press"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRevokeLinkId(activeShareLink.id)}
                  className="min-h-[44px] px-3 rounded-full text-xs font-semibold fv-press"
                  style={{
                    backgroundColor: "var(--fv-red-soft)",
                    color: "var(--fv-red)",
                  }}
                >
                  Revoke
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Lifecycle Transitions & Provenance Links */}
      <section className="rounded-2xl fv-surface p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2">
          {deal.status === "in_stock" && (
            <>
              <button
                type="button"
                onClick={onOpenMarkSold}
                className={`min-h-[44px] px-4 rounded-full text-xs fv-press ${
                  isDetailsDirty
                    ? "fv-btn-secondary font-semibold"
                    : "fv-btn-primary font-bold"
                }`}
              >
                Mark sold
              </button>
              <button
                type="button"
                onClick={onOpenRecordTrade}
                className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>Record trade</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenMarkRefunded}
            className="min-h-[44px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            <ShieldAlert
              className="w-3.5 h-3.5"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <span>
              {deal.status === "refunded" ? "Edit recovery" : "Mark refunded"}
            </span>
          </button>
        </div>

        {(!lineage || lineage.hops.length <= 1) &&
          (deal.tradedFromCode || deal.tradedToCode) && (
            <div className="flex flex-wrap items-center gap-2">
              {deal.tradedFromCode && (
                <button
                  type="button"
                  onClick={() => onOpenDealByCode(deal.tradedFromCode!)}
                  className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold"
                >
                  From {deal.tradedFromCode}
                </button>
              )}
              {deal.tradedToCode && (
                <button
                  type="button"
                  onClick={() => onOpenDealByCode(deal.tradedToCode!)}
                  className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold"
                >
                  To {deal.tradedToCode}
                </button>
              )}
            </div>
          )}
      </section>

      {lineage && lineage.hops.length > 1 && (
        <section
          data-testid="capital-cycle-lineage"
          aria-label="Capital Cycle Lineage"
          className="rounded-2xl fv-surface fv-divide-y overflow-hidden"
        >
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight">
              Capital Cycle Lineage
            </h2>
            <span className="text-xs font-semibold fv-muted fv-tabular">
              {lineage.hops.length} hops
            </span>
          </div>
          <ol className="fv-divide-y">
            {lineage.hops.map((hop) => {
              const statusMeta = LINEAGE_STATUS_META[hop.deal.status];
              const transitionSummary = hop.outgoingTrade
                ? formatTradeTransitionSummary(hop.outgoingTrade)
                : null;
              const hopContent = (
                <>
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span
                        className="w-5 h-5 rounded-full text-xs font-bold fv-tabular inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: hop.isCurrent
                            ? "var(--fv-accent-bg)"
                            : "var(--fv-subtle)",
                          color: hop.isCurrent
                            ? "var(--fv-accent-fg)"
                            : "var(--fv-muted)",
                        }}
                      >
                        {hop.index + 1}
                      </span>
                      <span className="text-sm font-bold tracking-tight fv-tabular">
                        {hop.deal.dealCode}
                      </span>
                      <span className="text-xs fv-muted truncate">
                        {hop.deal.currentRank}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hop.isCurrent && (
                        <span
                          className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--fv-accent-bg)",
                            color: "var(--fv-accent-fg)",
                          }}
                        >
                          Current
                        </span>
                      )}
                      <span
                        className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: statusMeta.bg,
                          color: statusMeta.color,
                        }}
                      >
                        {statusMeta.label}
                      </span>
                      {!hop.isCurrent && (
                        <ChevronRight
                          className="w-4 h-4 fv-muted shrink-0"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                  {transitionSummary && hop.outgoingTrade && (
                    <div className="mt-1 pl-7 text-xs fv-muted fv-tabular break-words">
                      → {hop.outgoingTrade.toDealCode}: {transitionSummary}
                    </div>
                  )}
                </>
              );

              return (
                <li key={hop.deal.id}>
                  {hop.isCurrent ? (
                    <button
                      type="button"
                      disabled
                      aria-current="step"
                      data-testid={`lineage-hop-${hop.deal.dealCode}`}
                      className="w-full min-h-[44px] px-4 py-3 text-left cursor-default"
                      style={{ backgroundColor: "var(--fv-subtle)" }}
                    >
                      {hopContent}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenDealByCode(hop.deal.dealCode)}
                      data-testid={`lineage-hop-${hop.deal.dealCode}`}
                      className="w-full min-h-[44px] px-4 py-3 text-left transition-colors hover:bg-[var(--fv-subtle)] fv-press"
                    >
                      {hopContent}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Unified Hairline Fee & Profit Breakdown Ladder */}
      <section
        data-testid="deal-fee-breakdown"
        className="rounded-2xl fv-surface fv-divide-y overflow-hidden"
      >
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold tracking-tight">
              Fee & Profit Breakdown
            </h2>
            {isPricingDirty && (
              <span
                data-testid="breakdown-unsaved-preview"
                className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: "var(--fv-amber-soft)",
                  color: "var(--fv-amber)",
                }}
              >
                Unsaved preview
              </span>
            )}
          </div>
          {missingSetup.length > 0 ? (
            <span
              className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: "var(--fv-amber-soft)",
                color: "var(--fv-amber)",
              }}
            >
              Missing {missingSetup.length}: {missingSetup.join(", ")}
            </span>
          ) : (
            <span
              className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: "var(--fv-green-soft)",
                color: "var(--fv-green)",
              }}
            >
              Proof ready
            </span>
          )}
        </div>

        {[
          { label: "Buy price", value: formatPhp(previewDeal.buyPrice) },
          {
            label: "MM fee (buy)",
            value: formatPhp(previewDeal.mmFeeBuy),
            tooltip: "mm" as const,
          },
          {
            label: "Outgoing transfer fee",
            value: formatPhp(previewDeal.transferFeeOut),
          },
          { label: "Other fees", value: formatPhp(previewDeal.otherFees) },
          { label: "Total cost tied up", value: formatPhp(totalCost), bold: true },
          {
            label:
              previewDeal.actualSellPrice !== null
                ? "Actual sell price"
                : "Target sell price",
            value: formatPhp(
              previewDeal.actualSellPrice ?? previewDeal.targetSellPrice
            ),
          },
          {
            label: "Sell-side fees (MM + in)",
            value: `-${formatPhp(sellFees)}`,
          },
        ].map((row) => (
          <div
            key={row.label}
            className={`px-4 ${"tooltip" in row && row.tooltip ? "py-1" : "py-3"} flex items-center justify-between text-xs`}
          >
            <span
              className={`inline-flex items-center gap-1 ${row.bold ? "font-bold" : "fv-muted"}`}
            >
              <span>{row.label}</span>
              {"tooltip" in row && row.tooltip && (
                <JargonTooltip term={row.tooltip} />
              )}
            </span>
            <span className={`${row.bold ? "font-bold" : "font-semibold"} fv-tabular`}>
              {row.value}
            </span>
          </div>
        ))}

        {deal.status === "refunded" && (
          <>
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <span className="fv-muted">Paid back to buyer</span>
              <span className="font-semibold fv-tabular">
                -{formatPhp(deal.refundPaidBack)}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <span className="fv-muted">Recovered from prior owner</span>
              <span className="font-semibold fv-tabular">
                +{formatPhp(deal.refundRecovered)}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <span className="fv-muted">Refund transfer fee</span>
              <span className="font-semibold fv-tabular">
                -{formatPhp(deal.refundTransferFee)}
              </span>
            </div>
          </>
        )}

        <div className="px-4 py-3.5 flex items-center justify-between text-sm">
          <span className="font-bold">
            {realizedProfit === null ? "Projected net profit" : "Realized net"}
          </span>
          <span
            className="font-bold fv-tabular"
            style={{
              color:
                (realizedProfit ?? projectedProfit) >= 0
                  ? "var(--fv-green)"
                  : "var(--fv-red)",
            }}
          >
            {formatSignedPhp(realizedProfit ?? projectedProfit)}
          </span>
        </div>
      </section>

      {/* Inline Deal & Bound Email Editor */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold tracking-tight">
            <button
              type="button"
              aria-expanded={showDetailsSection}
              onClick={() => setShowDetailsSection((prev) => !prev)}
              className="min-h-[44px] -ml-1.5 px-1.5 rounded-xl inline-flex items-center gap-2 text-left fv-press"
            >
              <span>Credentials & Listing Details</span>
              {!showDetailsSection && isDetailsDirty && (
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "var(--fv-amber-soft)",
                    color: "var(--fv-amber)",
                  }}
                >
                  Unsaved
                </span>
              )}
              {showDetailsSection ? (
                <ChevronUp
                  className="w-4 h-4 fv-muted shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="w-4 h-4 fv-muted shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              )}
            </button>
          </h2>
          <MaskedUsernameButton
            dealCode={deal.dealCode}
            loginUsername={deal.loginUsername}
            maskedUsername={maskUsername(deal.loginUsername)}
            isRevealed={isUsernameRevealed}
            onToggle={onToggleReveal}
          />
        </div>

        {showDetailsSection && (
          <form onSubmit={handleSaveDetails} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="dd-bound-email"
                className="block text-xs font-semibold fv-muted"
              >
                Holding Bound Email
              </label>
              <input
                ref={boundEmailInputRef}
                id="dd-bound-email"
                type="email"
                list="fv-bound-email-suggestions"
                value={boundEmail}
                aria-invalid={detailsErrors.boundEmail ? "true" : undefined}
                aria-describedby={
                  detailsErrors.boundEmail ? "dd-bound-email-error" : undefined
                }
                onChange={(e) => {
                  setBoundEmail(e.target.value);
                  if (detailsErrors.boundEmail) {
                    setDetailsErrors((prev) => ({
                      ...prev,
                      boundEmail: undefined,
                    }));
                  }
                }}
                placeholder="e.g. ken.hold03@gmail.com"
                className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
              />
              {detailsErrors.boundEmail && (
                <p
                  id="dd-bound-email-error"
                  data-testid="bound-email-error"
                  role="alert"
                  className="text-xs font-semibold"
                  style={{ color: "var(--fv-red)" }}
                >
                  {detailsErrors.boundEmail}
                </p>
              )}
              <datalist id="fv-bound-email-suggestions">
                {boundEmailSuggestions.map((email) => (
                  <option key={email} value={email} />
                ))}
              </datalist>
              {quickPickEmails.length > 0 && (
                <div
                  data-testid="bound-email-quick-picks"
                  className="flex flex-wrap gap-1.5 pt-1"
                >
                  {quickPickEmails.map((email) => (
                    <button
                      key={email}
                      type="button"
                      onClick={() => {
                        setBoundEmail(email);
                        if (detailsErrors.boundEmail) {
                          setDetailsErrors((prev) => ({
                            ...prev,
                            boundEmail: undefined,
                          }));
                        }
                      }}
                      className="min-h-[44px] px-3 py-1 rounded-full fv-subtle text-xs font-medium fv-press"
                    >
                      {email}
                    </button>
                  ))}
                </div>
              )}
            </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="dd-curr-rank"
              className="block text-xs font-semibold fv-muted"
            >
              Current Rank
            </label>
            <select
              id="dd-curr-rank"
              value={currentRank}
              onChange={(e) => setCurrentRank(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-xs font-medium"
            >
              {VALORANT_RANKS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="dd-peak-rank"
              className="block text-xs font-semibold fv-muted"
            >
              Peak Rank
            </label>
            <select
              id="dd-peak-rank"
              value={peakRank}
              onChange={(e) => setPeakRank(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-xs font-medium"
            >
              {VALORANT_RANKS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="dd-target-price"
              className="block text-xs font-semibold fv-muted"
            >
              Target Price (₱)
            </label>
            <input
              id="dd-target-price"
              type="text"
              inputMode="numeric"
              value={targetSellPrice}
              onChange={(e) =>
                setTargetSellPrice(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="dd-other-fees"
              className="block text-xs font-semibold fv-muted"
            >
              Other Fees (₱)
            </label>
            <input
              id="dd-other-fees"
              type="text"
              inputMode="numeric"
              value={otherFees}
              onChange={(e) =>
                setOtherFees(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="dd-highlight"
            className="block text-xs font-semibold fv-muted"
          >
            Highlight Note
          </label>
          <input
            id="dd-highlight"
            type="text"
            value={highlightNote}
            onChange={(e) => setHighlightNote(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="dd-drive-url"
            className="block text-xs font-semibold fv-muted"
          >
            Consolidated Proofs Link (Google Drive)
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={driveBackupUrlInputRef}
              id="dd-drive-url"
              type="url"
              value={driveBackupUrl}
              aria-invalid={detailsErrors.driveBackupUrl ? "true" : undefined}
              aria-describedby={
                detailsErrors.driveBackupUrl ? "dd-drive-url-error" : undefined
              }
              onChange={(e) => {
                setDriveBackupUrl(e.target.value);
                if (detailsErrors.driveBackupUrl) {
                  setDetailsErrors((prev) => ({
                    ...prev,
                    driveBackupUrl: undefined,
                  }));
                }
              }}
              placeholder="https://drive.google.com/drive/folders/…"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
            />
            {safeDriveHref && (
              <a
                href={safeDriveHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 rounded-xl fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Open Drive</span>
                <ExternalLink
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </a>
            )}
          </div>
          {detailsErrors.driveBackupUrl && (
            <p
              id="dd-drive-url-error"
              data-testid="drive-url-error"
              role="alert"
              className="text-xs font-semibold"
              style={{ color: "var(--fv-red)" }}
            >
              {detailsErrors.driveBackupUrl}
            </p>
          )}
        </div>

        <div className="pt-2 border-t fv-divider space-y-3">
          <button
            type="button"
            aria-expanded={showCostEditor}
            onClick={() => {
              setShowCostEditor((prev) => {
                if (prev) setUsernameUnlocked(false);
                return !prev;
              });
            }}
            className="min-h-[44px] w-full px-3.5 rounded-xl fv-subtle text-xs font-semibold flex items-center justify-between gap-2 fv-press"
          >
            <span>
              {deal.status === "sold"
                ? "Edit username, costs & sale figures"
                : "Edit username, costs & fees"}
            </span>
            {showCostEditor ? (
              <ChevronUp className="w-4 h-4 fv-muted" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 fv-muted" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>

          {showCostEditor && (
            <div data-testid="deal-cost-editor" className="space-y-3">
              <div className="space-y-1">
                {usernameUnlocked ? (
                  <>
                    <label
                      htmlFor="dd-login-username"
                      className="block text-xs font-semibold fv-muted"
                    >
                      Riot Login Username
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        ref={loginUsernameInputRef}
                        id="dd-login-username"
                        type="text"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        autoComplete="off"
                        value={loginUsername}
                        aria-invalid={
                          detailsErrors.loginUsername ? "true" : undefined
                        }
                        aria-describedby={
                          detailsErrors.loginUsername
                            ? "dd-login-username-error"
                            : undefined
                        }
                        onChange={(e) => {
                          setLoginUsername(e.target.value);
                          if (detailsErrors.loginUsername) {
                            setDetailsErrors((prev) => ({
                              ...prev,
                              loginUsername: undefined,
                            }));
                          }
                        }}
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm fv-mono font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setUsernameUnlocked(false)}
                        className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold shrink-0 fv-press"
                      >
                        Lock
                      </button>
                    </div>
                    {detailsErrors.loginUsername && (
                      <p
                        id="dd-login-username-error"
                        data-testid="login-username-error"
                        role="alert"
                        className="text-xs font-semibold"
                        style={{ color: "var(--fv-red)" }}
                      >
                        {detailsErrors.loginUsername}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <span className="block text-xs font-semibold fv-muted">
                      Riot Login Username
                    </span>
                    <div
                      data-testid="cost-editor-username-locked"
                      className="flex items-center justify-between gap-2 min-h-[44px] px-3.5 rounded-xl fv-subtle"
                    >
                      <span
                        className="text-sm fv-mono font-medium fv-muted"
                        translate="no"
                      >
                        {maskUsername(loginUsername)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setUsernameUnlocked(true)}
                        className="min-h-[44px] -mr-2 px-3.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 fv-press"
                      >
                        <Lock
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>Unlock username</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="dd-buy-price"
                    className="block text-xs font-semibold fv-muted"
                  >
                    Buy Price (₱)
                  </label>
                  <input
                    id="dd-buy-price"
                    type="text"
                    inputMode="numeric"
                    value={buyPrice}
                    onChange={(e) =>
                      setBuyPrice(e.target.value.replace(/[^\d]/g, ""))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-bold fv-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="dd-mm-buy"
                    className="block text-xs font-semibold fv-muted"
                  >
                    MM Fee Buy (₱)
                  </label>
                  <input
                    id="dd-mm-buy"
                    type="text"
                    inputMode="numeric"
                    value={mmFeeBuy}
                    onChange={(e) =>
                      setMmFeeBuy(e.target.value.replace(/[^\d]/g, ""))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="dd-fee-out"
                    className="block text-xs font-semibold fv-muted"
                  >
                    Out Fee (₱)
                  </label>
                  <input
                    id="dd-fee-out"
                    type="text"
                    inputMode="numeric"
                    value={transferFeeOut}
                    onChange={(e) =>
                      setTransferFeeOut(e.target.value.replace(/[^\d]/g, ""))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="dd-fee-in"
                    className="block text-xs font-semibold fv-muted"
                  >
                    In Fee (₱)
                  </label>
                  <input
                    id="dd-fee-in"
                    type="text"
                    inputMode="numeric"
                    value={transferFeeIn}
                    onChange={(e) =>
                      setTransferFeeIn(e.target.value.replace(/[^\d]/g, ""))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                  />
                </div>
              </div>

              {deal.status === "sold" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="dd-actual-sell"
                      className="block text-xs font-semibold fv-muted"
                    >
                      Actual Sell Price (₱)
                    </label>
                    <input
                      id="dd-actual-sell"
                      type="text"
                      inputMode="numeric"
                      value={actualSellPrice}
                      onChange={(e) =>
                        setActualSellPrice(e.target.value.replace(/[^\d]/g, ""))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-bold fv-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="dd-mm-sell"
                      className="block text-xs font-semibold fv-muted"
                    >
                      Sell MM Fee (₱)
                    </label>
                    <input
                      id="dd-mm-sell"
                      type="text"
                      inputMode="numeric"
                      value={mmFeeSell}
                      onChange={(e) =>
                        setMmFeeSell(e.target.value.replace(/[^\d]/g, ""))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <FlagToggleStrip flags={flags} onChange={setFlags} />

          <div className="flex flex-wrap items-center gap-2">
            {isDetailsDirty && (
              <span
                data-testid="unsaved-details-badge"
                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: "var(--fv-amber-soft)",
                  color: "var(--fv-amber)",
                }}
              >
                Unsaved changes
              </span>
            )}
            <button
              type="submit"
              disabled={savingDetails}
              data-dirty={isDetailsDirty ? "true" : "false"}
              className={`min-h-[44px] px-5 rounded-full text-xs font-bold fv-press ${
                isDetailsDirty ? "fv-btn-primary" : "fv-btn-secondary"
              }`}
            >
              {savingDetails
                ? "Saving…"
                : isDetailsDirty
                  ? "Save details •"
                  : "Save details"}
            </button>
          </div>
        </div>
          </form>
        )}
      </section>

      {/* Ordered Owner Chain Editor */}
      <section
        data-testid="owner-chain-section"
        className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4"
      >
        <h2 className="text-sm font-bold tracking-tight">
          <button
            type="button"
            aria-expanded={showOwnerChainSection}
            onClick={() => setShowOwnerChainSection((prev) => !prev)}
            className="w-full min-h-[44px] -my-1 flex items-center justify-between gap-2 text-left fv-press"
          >
            <span>Owner Chain (1st Owner → Current)</span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-normal fv-muted fv-tabular">
                {ownerEntries.length}{" "}
                {ownerEntries.length === 1 ? "owner" : "owners"}
              </span>
              {showOwnerChainSection ? (
                <ChevronUp
                  className="w-4 h-4 fv-muted"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="w-4 h-4 fv-muted"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              )}
            </span>
          </button>
        </h2>

        {showOwnerChainSection && (
          <>
        {ownerEntries.length > 0 && (
          <div className="rounded-xl fv-subtle fv-divide-y overflow-hidden">
            {ownerEntries.map((entry, idx) => {
              const safeHref = safeExternalHref(entry.fbProfileUrl);
              return (
                <div
                  key={entry.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold break-words">
                      {idx + 1}. {entry.ownerName || `Owner ${idx + 1}`}
                    </div>
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center min-h-[44px] py-2 max-w-full fv-muted underline underline-offset-2 hover:opacity-80"
                      >
                        <span className="min-w-0 break-words">
                          {entry.fbProfileUrl}
                        </span>
                      </a>
                    ) : (
                      <div className="fv-muted break-words py-1">
                        {entry.fbProfileUrl}
                      </div>
                    )}
                    {entry.note && (
                      <div className="fv-muted break-words">{entry.note}</div>
                    )}
                  </div>
                <div className="flex items-center flex-wrap gap-1.5 sm:shrink-0">
                  {confirmRemoveOwnerId === entry.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveOwnerId(null)}
                        className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold fv-press"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        aria-label={`Confirm remove owner ${idx + 1}`}
                        onClick={() => {
                          setConfirmRemoveOwnerId(null);
                          void handleRemoveOwner(entry.id);
                        }}
                        className="min-h-[44px] px-3 rounded-full text-xs font-bold fv-press"
                        style={{
                          backgroundColor: "var(--fv-red)",
                          color: "var(--fv-danger-fg)",
                        }}
                      >
                        Confirm remove
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit owner ${idx + 1}`}
                        onClick={() => {
                          setEditingOwnerId(entry.id);
                          setNewOwnerName(entry.ownerName);
                          setNewOwnerFbUrl(entry.fbProfileUrl);
                          setNewOwnerNote(entry.note ?? "");
                          setOwnerFbUrlError(null);
                        }}
                        className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center"
                      >
                        <Pencil
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move owner ${idx + 1} up`}
                        disabled={idx === 0}
                        onClick={() => void handleMoveOwner(idx, -1)}
                        className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center disabled:opacity-40"
                      >
                        <ArrowUp
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move owner ${idx + 1} down`}
                        disabled={idx === ownerEntries.length - 1}
                        onClick={() => void handleMoveOwner(idx, 1)}
                        className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center disabled:opacity-40"
                      >
                        <ArrowDown
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove owner ${idx + 1}`}
                        onClick={() => setConfirmRemoveOwnerId(entry.id)}
                        className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center fv-press"
                        style={{
                          backgroundColor: "var(--fv-red-soft)",
                          color: "var(--fv-red)",
                        }}
                      >
                        <Trash2
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                    </>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}

        <form
          onSubmit={handleAddOwner}
          noValidate
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-start"
        >
          <div className="space-y-1">
            <label
              htmlFor="dd-owner-name"
              className="block text-xs font-semibold fv-muted"
            >
              Owner name
            </label>
            <input
              id="dd-owner-name"
              type="text"
              value={newOwnerName}
              onChange={(e) => setNewOwnerName(e.target.value)}
              placeholder="e.g. Marco Reyes"
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="dd-owner-fb-url"
              className="block text-xs font-semibold fv-muted"
            >
              Facebook profile URL
            </label>
            <input
              ref={ownerFbUrlInputRef}
              id="dd-owner-fb-url"
              type="url"
              required
              value={newOwnerFbUrl}
              aria-invalid={ownerFbUrlError ? "true" : undefined}
              aria-describedby={
                ownerFbUrlError ? "dd-owner-fb-url-error" : undefined
              }
              onChange={(e) => {
                setNewOwnerFbUrl(e.target.value);
                if (ownerFbUrlError) setOwnerFbUrlError(null);
              }}
              placeholder="https://facebook.com/marco.reyes"
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
            />
            {ownerFbUrlError && (
              <p
                id="dd-owner-fb-url-error"
                data-testid="owner-fb-url-error"
                role="alert"
                className="text-xs font-semibold"
                style={{ color: "var(--fv-red)" }}
              >
                {ownerFbUrlError}
              </p>
            )}
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0 space-y-1">
              <label
                htmlFor="dd-owner-note"
                className="block text-xs font-semibold fv-muted"
              >
                Owner note
              </label>
              <input
                id="dd-owner-note"
                type="text"
                value={newOwnerNote}
                onChange={(e) => setNewOwnerNote(e.target.value)}
                placeholder="e.g. OG owner, verified ID"
                className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1 shrink-0 fv-press"
            >
              {editingOwnerId ? (
                <Check
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              ) : (
                <Plus
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              )}
              <span>{editingOwnerId ? "Save" : "Add"}</span>
            </button>
            {editingOwnerId && (
              <button
                type="button"
                onClick={() => {
                  setEditingOwnerId(null);
                  setNewOwnerName("");
                  setNewOwnerFbUrl("");
                  setNewOwnerNote("");
                  setOwnerFbUrlError(null);
                }}
                className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Acquisition Middleman subsection (hairline-divided, zero nested cards) */}
        <div
          data-testid="acquisition-mm-section"
          className="border-t pt-4 space-y-3"
          style={{ borderColor: "var(--fv-border)" }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-xs font-bold tracking-tight">
                Acquisition Middleman
              </h3>
              <p className="text-xs fv-muted mt-0.5">
                Optional group-admin FB link included in MM text handover.
              </p>
            </div>
            {savedAcquisitionMmHref && (
              <a
                href={savedAcquisitionMmHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open saved acquisition middleman profile"
                className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 fv-press shrink-0"
              >
                <span>Open</span>
                <ExternalLink
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </a>
            )}
          </div>

          {settings.savedMiddlemen.length > 0 ? (
            <div
              role="group"
              aria-label="Saved middlemen quick-pick"
              className="flex flex-wrap gap-2"
            >
              {settings.savedMiddlemen.map((entry) => {
                const isSelected =
                  Boolean(normalizedAcquisitionMmUrl) &&
                  normalizedAcquisitionMmUrl ===
                    normalizeFbProfileUrl(entry.fbProfileUrl);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={savingAcquisitionMm}
                    onClick={() =>
                      void handleToggleAcquisitionMmChip(
                        entry.name,
                        entry.fbProfileUrl
                      )
                    }
                    className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press disabled:opacity-50 ${
                      isSelected ? "border" : "fv-btn-secondary"
                    }`}
                    style={
                      isSelected
                        ? {
                            backgroundColor: "var(--fv-green-soft)",
                            color: "var(--fv-green)",
                            borderColor: "var(--fv-green)",
                          }
                        : undefined
                    }
                  >
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate max-w-[200px]">{entry.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs fv-muted">
              Add regular middlemen in Settings for 1-tap quick-pick chips, or
              paste a Facebook URL below.
            </p>
          )}

          <form
            onSubmit={handleSaveAcquisitionMmUrl}
            noValidate
            className="space-y-1.5"
          >
            <label
              htmlFor="dd-acquisition-mm-url"
              className="block text-xs font-semibold fv-muted"
            >
              Acquisition Middleman FB URL
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                ref={acquisitionMmUrlInputRef}
                id="dd-acquisition-mm-url"
                type="text"
                inputMode="url"
                autoComplete="url"
                value={acquisitionMmUrl}
                aria-invalid={acquisitionMmError ? "true" : undefined}
                aria-describedby={
                  acquisitionMmError ? "dd-acquisition-mm-url-error" : undefined
                }
                onChange={(e) => {
                  setAcquisitionMmUrl(e.target.value);
                  if (acquisitionMmError) setAcquisitionMmError(null);
                }}
                placeholder="https://www.facebook.com/share/..."
                className="w-full sm:flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={savingAcquisitionMm}
                  className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 fv-press disabled:opacity-50"
                >
                  <Check
                    className="w-3.5 h-3.5"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span>{savingAcquisitionMm ? "Saving…" : "Save"}</span>
                </button>
                {(deal.acquisitionMmFbUrl || acquisitionMmUrl.trim()) && (
                  <button
                    type="button"
                    disabled={savingAcquisitionMm}
                    aria-label="Clear acquisition middleman"
                    onClick={() => void handleClearAcquisitionMm()}
                    className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1 fv-press disabled:opacity-50"
                  >
                    <X
                      className="w-3.5 h-3.5"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>
            {acquisitionMmError && (
              <p
                id="dd-acquisition-mm-url-error"
                data-testid="acquisition-mm-url-error"
                role="alert"
                className="text-xs font-semibold"
                style={{ color: "var(--fv-red)" }}
              >
                {acquisitionMmError}
              </p>
            )}
          </form>
        </div>
          </>
        )}
      </section>

      {/* Proof Pack Vault Gallery */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold tracking-tight">
          <button
            type="button"
            aria-expanded={showProofVaultSection}
            onClick={() => setShowProofVaultSection((prev) => !prev)}
            className="w-full min-h-[44px] -my-1 flex items-center justify-between gap-2 text-left fv-press"
          >
            <span>Proof Pack Vault</span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-normal fv-muted fv-tabular">
                {deal.proofFiles.length}{" "}
                {deal.proofFiles.length === 1 ? "file" : "files"}
              </span>
              {showProofVaultSection ? (
                <ChevronUp
                  className="w-4 h-4 fv-muted"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="w-4 h-4 fv-muted"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              )}
            </span>
          </button>
        </h2>

        {showProofVaultSection && (
          <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs fv-muted">
            Untouched PNG, JPEG, WebP, or PDF up to 10 MB per file.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Proof category"
              value={proofCategory}
              onChange={(e) =>
                setProofCategory(e.target.value as ProofCategory)
              }
              className="min-h-[44px] px-3 rounded-xl fv-subtle text-xs font-semibold"
            >
              {(Object.keys(CATEGORY_LABELS) as ProofCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <label className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer fv-press focus-within:ring-2 focus-within:ring-[var(--fv-focus)] focus-within:ring-offset-2">
              <Upload
                className="w-3.5 h-3.5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span>{uploadingProof ? "Uploading…" : "Upload proof"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleProofFileSelect}
                disabled={uploadingProof}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {deal.proofFiles.length === 0 ? (
          <div className="rounded-xl fv-subtle p-4 text-xs fv-muted">
            No proof files attached yet.
          </div>
        ) : (
          <div className="rounded-xl fv-subtle fv-divide-y overflow-hidden">
            {deal.proofFiles.map((proof) => (
              <div
                key={proof.id}
                className="p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {previewUrls[proof.id] &&
                  proof.mimeType.startsWith("image/") ? (
                    <button
                      type="button"
                      aria-label={`Preview ${proof.displayName}`}
                      onClick={() =>
                        setActivePreview({
                          url: previewUrls[proof.id],
                          displayName: proof.displayName,
                        })
                      }
                      className="w-11 h-11 rounded-lg overflow-hidden shrink-0 fv-press"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
                      <img
                        src={previewUrls[proof.id]}
                        alt={proof.displayName}
                        className="w-full h-full object-cover rounded-lg fv-proof-outline"
                      />
                    </button>
                  ) : previewUrls[proof.id] ? (
                    <a
                      href={previewUrls[proof.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${proof.displayName}`}
                      className="w-11 h-11 rounded-lg fv-surface flex items-center justify-center shrink-0 fv-press"
                    >
                      <Archive
                        className="w-4 h-4 fv-muted"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <span className="w-11 h-11 rounded-lg fv-surface flex items-center justify-center shrink-0">
                      <Archive
                        className="w-4 h-4 fv-muted"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold break-words">{proof.displayName}</div>
                    <div className="fv-muted">
                      {CATEGORY_LABELS[proof.category]} ·{" "}
                      {formatBytes(proof.fileSizeBytes)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmRemoveProofId === proof.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveProofId(null)}
                        className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold fv-press"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        aria-label={`Confirm delete ${proof.displayName}`}
                        onClick={() => {
                          setConfirmRemoveProofId(null);
                          void onRemoveProof(proof.id);
                        }}
                        className="min-h-[44px] px-3 rounded-full text-xs font-bold fv-press"
                        style={{
                          backgroundColor: "var(--fv-red)",
                          color: "var(--fv-danger-fg)",
                        }}
                      >
                        Confirm delete
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label={`Download ${proof.displayName}`}
                        onClick={async () => {
                          try {
                            const bytes = await onGetProofBytes(proof);
                            const safeCopy = new Uint8Array(bytes.byteLength);
                            safeCopy.set(bytes);
                            triggerBlobDownload(
                              proof.displayName,
                              safeCopy,
                              proof.mimeType
                            );
                          } catch (error) {
                            onNotify(
                              error instanceof Error
                                ? error.message
                                : "Could not download proof file. Check your connection and try again.",
                              false,
                              "error"
                            );
                          }
                        }}
                        className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center"
                      >
                        <Download
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${proof.displayName}`}
                        onClick={() => setConfirmRemoveProofId(proof.id)}
                        className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center fv-press"
                        style={{
                          backgroundColor: "var(--fv-red-soft)",
                          color: "var(--fv-red)",
                        }}
                      >
                        <Trash2
                          className="w-3.5 h-3.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
          </>
        )}
      </section>

      {/* Danger Zone: 2-Step Deal Delete */}
      <section className="rounded-2xl fv-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs fv-muted">
          Deleting removes this deal and all attached proof objects.
        </div>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[44px] px-4 rounded-full text-xs font-semibold fv-press"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            Delete deal
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void onDeleteDeal()}
              className="min-h-[44px] px-4 rounded-full text-xs font-bold fv-press"
              style={{
                backgroundColor: "var(--fv-red)",
                color: "var(--fv-danger-fg)",
              }}
            >
              Confirm delete
            </button>
          </div>
        )}
      </section>

      {activePreview &&
        typeof document !== "undefined" &&
        createPortal(
          <ProofPreviewModal
            preview={activePreview}
            onClose={() => setActivePreview(null)}
          />,
          document.body
        )}
    </div>
  );
}
