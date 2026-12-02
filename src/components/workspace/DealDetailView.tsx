"use client";

import { useEffect, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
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
import { formatPhp, formatSignedPhp, maskUsername } from "@/lib/domain/format";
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
  type Deal,
  type OwnerChainEntry,
  type ProofCategory,
  type ProofFileRecord,
  type ShareLinkRecord,
  type UpdateDealInput,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { createStoreZip } from "@/lib/domain/zip";
import { AgingPill } from "@/components/demo/AgingPill";
import { MaskedUsernameButton } from "@/components/demo/MaskedUsernameButton";

interface DealDetailViewProps {
  deal: Deal;
  allDeals: Deal[];
  settings: WorkspaceSettings;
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
  onCreateShareLink: () => Promise<ShareLinkRecord>;
  onRevokeShareLink: (linkId: string) => Promise<void>;
  onOpenMarkSold: () => void;
  onOpenRecordTrade: () => void;
  onOpenMarkRefunded: () => void;
  onDeleteDeal: () => Promise<void>;
  onCopyText: (text: string, label: string) => void;
  onNotify: (message: string, haptic?: boolean) => void;
}

const BANNER_CLASS: Record<Deal["bannerVariant"], string> = {
  "skin-1": "fv-skin-1",
  "skin-2": "fv-skin-2",
  "skin-3": "fv-skin-3",
};

const CATEGORY_LABELS: Record<ProofCategory, string> = {
  skin_image: "Skin Showcase",
  wtr_email: "WTR Email",
  receipt: "Receipt",
  prior_mm_gc: "Prior MM GC",
  other: "Other Proof",
};

function triggerBlobDownload(filename: string, bytes: Uint8Array, mime: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function DealDetailView({
  deal,
  settings,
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

  // Owner chain editor state
  const [ownerEntries, setOwnerEntries] = useState<OwnerChainEntry[]>(
    deal.ownerChain
  );
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [newOwnerName, setNewOwnerName] = useState("");
  const [newOwnerFbUrl, setNewOwnerFbUrl] = useState("");
  const [newOwnerNote, setNewOwnerNote] = useState("");

  // Proof upload state
  const [proofCategory, setProofCategory] =
    useState<ProofCategory>("skin_image");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyHandover, setBusyHandover] = useState<string | null>(null);

  useEffect(() => {
    setBoundEmail(deal.boundEmail);
    setCurrentRank(deal.currentRank);
    setPeakRank(deal.peakRank);
    setTargetSellPrice(String(deal.targetSellPrice));
    setOtherFees(String(deal.otherFees));
    setHighlightNote(deal.highlightNote);
    setDriveBackupUrl(deal.driveBackupUrl ?? "");
    setFlags(deal.flags);
    setOwnerEntries(deal.ownerChain);
    setConfirmDelete(false);
  }, [deal]);

  useEffect(() => {
    let cancelled = false;
    async function resolvePreviews() {
      const next: Record<string, string> = {};
      for (const proof of deal.proofFiles) {
        if (proof.dataUrl) {
          next[proof.id] = proof.dataUrl;
        } else if (proof.storageKey) {
          const url = await onGetProofPreviewUrl(proof);
          if (url) next[proof.id] = url;
        }
      }
      if (!cancelled) setPreviewUrls(next);
    }
    void resolvePreviews();
    return () => {
      cancelled = true;
    };
  }, [deal.proofFiles, onGetProofPreviewUrl]);

  const now = new Date();
  const aging = calculateAging(deal, now, settings);
  const missingSetup = calculateMissingSetup(deal);
  const totalCost = calculateTotalCost(deal);
  const sellFees = calculateSellFees(deal);
  const projectedProfit = calculateProjectedProfit(deal);
  const realizedProfit = calculateRealizedProfit(deal);
  const skinProof = deal.proofFiles.find((f) => f.category === "skin_image");
  const heroImageUrl = skinProof ? previewUrls[skinProof.id] : undefined;

  const activeShareLink = shareLinks.find(
    (link) => !link.revokedAt && new Date(link.expiresAt) > now
  );

  async function handleSaveDetails(event: React.FormEvent) {
    event.preventDefault();
    setSavingDetails(true);
    try {
      await onSaveDeal({
        boundEmail: boundEmail.trim(),
        currentRank,
        peakRank,
        targetSellPrice: Number.parseInt(targetSellPrice || "0", 10) || 0,
        otherFees: Number.parseInt(otherFees || "0", 10) || 0,
        highlightNote: highlightNote.trim(),
        driveBackupUrl: driveBackupUrl.trim(),
        flags,
      });
      onNotify("Deal details saved", true);
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleAddOwner(event: React.FormEvent) {
    event.preventDefault();
    if (!newOwnerFbUrl.trim()) return;
    const next: OwnerChainEntry[] = editingOwnerId
      ? ownerEntries.map((entry) =>
          entry.id === editingOwnerId
            ? {
                ...entry,
                ownerName: newOwnerName.trim(),
                fbProfileUrl: newOwnerFbUrl.trim(),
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
            fbProfileUrl: newOwnerFbUrl.trim(),
            note: newOwnerNote.trim() || undefined,
          },
        ];
    setOwnerEntries(next);
    setEditingOwnerId(null);
    setNewOwnerName("");
    setNewOwnerFbUrl("");
    setNewOwnerNote("");
    await onSaveOwnerChain(next);
    onNotify("Owner chain updated", true);
  }

  async function handleMoveOwner(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= ownerEntries.length) return;
    const copy = [...ownerEntries];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    const reindexed = copy.map((entry, idx) => ({ ...entry, position: idx + 1 }));
    setOwnerEntries(reindexed);
    await onSaveOwnerChain(reindexed);
  }

  async function handleRemoveOwner(id: string) {
    const filtered = ownerEntries
      .filter((entry) => entry.id !== id)
      .map((entry, idx) => ({ ...entry, position: idx + 1 }));
    setOwnerEntries(filtered);
    await onSaveOwnerChain(filtered);
    onNotify("Owner removed", true);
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
      onNotify(check.error);
      return;
    }
    setUploadingProof(true);
    try {
      await onUploadProof(proofCategory, file);
      onNotify(`Uploaded ${file.name}`, true);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : "Failed to upload proof."
      );
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSavePng() {
    setBusyHandover("png");
    try {
      const bytes = skinProof
        ? await onGetProofBytes(skinProof)
        : await generateDemoProofPng(deal);
      const ext = skinProof?.displayName.split(".").pop() || "png";
      triggerBlobDownload(
        `${deal.dealCode}_skin.${ext}`,
        bytes,
        skinProof?.mimeType || "image/png"
      );
      onNotify(`Saved ${deal.dealCode} PNG`, true);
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
        entries.push({
          name: `${deal.dealCode}_showcase.png`,
          data: await generateDemoProofPng(deal),
        });
      } else {
        for (const proof of deal.proofFiles) {
          const bytes = await onGetProofBytes(proof);
          entries.push({ name: proof.displayName, data: bytes });
        }
      }
      const zipBytes = createStoreZip(entries);
      triggerBlobDownload(
        `${deal.dealCode}_proof.zip`,
        zipBytes,
        "application/zip"
      );
      onNotify(`Downloaded ${deal.dealCode}_proof.zip`, true);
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
      onCopyText(shareUrl, `24h proof link copied (${deal.dealCode})`);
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
          className={`relative h-56 sm:h-64 w-full ${BANNER_CLASS[deal.bannerVariant]} p-5 flex flex-col justify-between overflow-hidden`}
        >
          {heroImageUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
              <img
                src={heroImageUrl}
                alt={`${deal.dealCode} skin showcase`}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/35"
                aria-hidden="true"
              />
            </>
          )}

          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-full fv-rank-pill">
              {deal.currentRank}
            </span>
            <div className="flex items-center gap-2">
              {deal.status === "in_stock" && <AgingPill aging={aging} onArtwork />}
              <button
                type="button"
                onClick={() => void handleSavePng()}
                disabled={busyHandover === "png"}
                className="min-h-[44px] px-3.5 rounded-full fv-glass-pill text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
              >
                <Download
                  className="w-3.5 h-3.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>Save PNG</span>
              </button>
            </div>
          </div>

          <div className="relative z-10 min-w-0">
            <div className="text-xs text-white/80 font-medium">
              Peak {deal.peakRank}
              {deal.tradedFromCode && ` · Traded from ${deal.tradedFromCode}`}
              {deal.tradedToCode && ` · Traded into ${deal.tradedToCode}`}
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
              {deal.highlightNote || "Valorant Account"}
            </h1>
          </div>
        </div>

        {/* Wise 4-Circle Handover Action Bar */}
        <div className="p-4 border-t fv-divider grid grid-cols-4 gap-2">
          {[
            {
              id: "fb",
              label: "FB Post",
              Icon: Copy,
              onClick: () =>
                onCopyText(
                  buildFbCaption(deal),
                  `Copied FB Caption for ${deal.dealCode}`
                ),
            },
            {
              id: "mm",
              label: "MM Text",
              Icon: FileText,
              onClick: () =>
                onCopyText(
                  buildMmHandover(deal),
                  `Copied MM Handover for ${deal.dealCode}`
                ),
            },
            {
              id: "zip",
              label: "ZIP Pack",
              Icon: FileArchive,
              onClick: () => void handleDownloadZip(),
            },
            {
              id: "link",
              label: "24h Link",
              Icon: Link2,
              onClick: () => void handleCreate24hLink(),
            },
          ].map(({ id, label, Icon, onClick }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              disabled={busyHandover !== null}
              className="min-h-[64px] rounded-2xl fv-press flex flex-col items-center justify-center gap-1.5 p-2"
            >
              <span className="w-11 h-11 rounded-full fv-subtle flex items-center justify-center">
                <Icon className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold">{label}</span>
            </button>
          ))}
        </div>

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
            <div className="flex items-center gap-2">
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
              <button
                type="button"
                onClick={() => void onRevokeShareLink(activeShareLink.id)}
                className="min-h-[44px] px-3 rounded-full text-xs font-semibold"
                style={{
                  backgroundColor: "var(--fv-red-soft)",
                  color: "var(--fv-red)",
                }}
              >
                Revoke
              </button>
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
                className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold"
              >
                Mark Sold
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
                <span>Record Trade</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenMarkRefunded}
            className="min-h-[44px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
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
              {deal.status === "refunded" ? "Edit Recovery" : "Mark Refunded"}
            </span>
          </button>
        </div>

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
      </section>

      {/* Unified Hairline Fee & Profit Breakdown Ladder */}
      <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-tight">
            Fee & Profit Breakdown
          </h2>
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
          { label: "Buy price", value: formatPhp(deal.buyPrice) },
          { label: "MM fee (buy)", value: formatPhp(deal.mmFeeBuy) },
          {
            label: "Outgoing transfer fee",
            value: formatPhp(deal.transferFeeOut),
          },
          { label: "Other fees", value: formatPhp(deal.otherFees) },
          { label: "Total cost tied up", value: formatPhp(totalCost), bold: true },
          {
            label:
              deal.actualSellPrice !== null
                ? "Actual sell price"
                : "Target sell price",
            value: formatPhp(deal.actualSellPrice ?? deal.targetSellPrice),
          },
          {
            label: "Sell-side fees (MM + in)",
            value: `-${formatPhp(sellFees)}`,
          },
        ].map((row) => (
          <div
            key={row.label}
            className="px-4 py-3 flex items-center justify-between text-xs"
          >
            <span className={row.bold ? "font-bold" : "fv-muted"}>
              {row.label}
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
      <form
        onSubmit={handleSaveDetails}
        className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold tracking-tight">
            Credentials & Listing Details
          </h2>
          <MaskedUsernameButton
            dealCode={deal.dealCode}
            loginUsername={deal.loginUsername}
            maskedUsername={maskUsername(deal.loginUsername)}
            isRevealed={isUsernameRevealed}
            onToggle={onToggleReveal}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="dd-bound-email"
            className="block text-xs font-semibold fv-muted"
          >
            Holding Bound Email
          </label>
          <input
            id="dd-bound-email"
            type="email"
            list="fv-bound-email-suggestions"
            value={boundEmail}
            onChange={(e) => setBoundEmail(e.target.value)}
            placeholder="e.g. ken.hold03@gmail.com"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
          />
          <datalist id="fv-bound-email-suggestions">
            {boundEmailSuggestions.map((email) => (
              <option key={email} value={email} />
            ))}
          </datalist>
          {boundEmailSuggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {boundEmailSuggestions.map((email) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => setBoundEmail(email)}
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
            Google Drive Backup URL (optional cold archive)
          </label>
          <input
            id="dd-drive-url"
            type="url"
            value={driveBackupUrl}
            onChange={(e) => setDriveBackupUrl(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "wtr", label: "WTR" },
                { key: "receipts", label: "Receipts" },
                { key: "cleanPremier", label: "Clean Premier" },
              ] as const
            ).map(({ key, label }) => {
              const active = flags[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setFlags((prev) => ({ ...prev, [key]: !prev[key] }))
                  }
                  className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--fv-accent-bg)",
                          color: "var(--fv-accent-fg)",
                        }
                      : {
                          backgroundColor: "var(--fv-subtle)",
                          color: "var(--fv-muted)",
                        }
                  }
                >
                  {active && <Check className="w-3.5 h-3.5" strokeWidth={1.8} />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={savingDetails}
            className="min-h-[44px] px-5 rounded-full fv-btn-primary text-xs font-bold"
          >
            {savingDetails ? "Saving…" : "Save Details"}
          </button>
        </div>
      </form>

      {/* Ordered Owner Chain Editor */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-tight">
            Owner Chain (1st Owner → Current)
          </h2>
          <span className="text-xs fv-muted fv-tabular">
            {ownerEntries.length}{" "}
            {ownerEntries.length === 1 ? "owner" : "owners"}
          </span>
        </div>

        {ownerEntries.length > 0 && (
          <div className="rounded-xl fv-subtle fv-divide-y overflow-hidden">
            {ownerEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className="p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {idx + 1}. {entry.ownerName || `Owner ${idx + 1}`}
                  </div>
                  <div className="fv-muted truncate">{entry.fbProfileUrl}</div>
                  {entry.note && (
                    <div className="fv-muted truncate">{entry.note}</div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Edit owner ${idx + 1}`}
                    onClick={() => {
                      setEditingOwnerId(entry.id);
                      setNewOwnerName(entry.ownerName);
                      setNewOwnerFbUrl(entry.fbProfileUrl);
                      setNewOwnerNote(entry.note ?? "");
                    }}
                    className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center"
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move owner ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => void handleMoveOwner(idx, -1)}
                    className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move owner ${idx + 1} down`}
                    disabled={idx === ownerEntries.length - 1}
                    onClick={() => void handleMoveOwner(idx, 1)}
                    className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove owner ${idx + 1}`}
                    onClick={() => void handleRemoveOwner(entry.id)}
                    className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--fv-red-soft)",
                      color: "var(--fv-red)",
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddOwner} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={newOwnerName}
            onChange={(e) => setNewOwnerName(e.target.value)}
            placeholder="Owner name (optional)"
            className="min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
          />
          <input
            type="url"
            required
            value={newOwnerFbUrl}
            onChange={(e) => setNewOwnerFbUrl(e.target.value)}
            placeholder="https://fb.com/profile..."
            className="min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newOwnerNote}
              onChange={(e) => setNewOwnerNote(e.target.value)}
              placeholder="Note (optional)"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              {editingOwnerId ? (
                <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
              ) : (
                <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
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
                }}
                className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Proof Pack Vault Gallery */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-tight">Proof Pack Vault</h2>
            <p className="text-xs fv-muted">
              Untouched PNG, JPEG, WebP, or PDF up to 10 MB per file.
            </p>
          </div>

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
            <label className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>{uploadingProof ? "Uploading…" : "Upload Proof"}</span>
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
                <div className="flex items-center gap-3 min-w-0">
                  {previewUrls[proof.id] &&
                  proof.mimeType.startsWith("image/") ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- untouched original media */
                    <img
                      src={previewUrls[proof.id]}
                      alt={proof.displayName}
                      className="w-11 h-11 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-lg fv-surface flex items-center justify-center shrink-0">
                      <Archive className="w-4 h-4 fv-muted" strokeWidth={1.8} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold truncate">{proof.displayName}</div>
                    <div className="fv-muted">
                      {CATEGORY_LABELS[proof.category]} ·{" "}
                      {formatBytes(proof.fileSizeBytes)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Download ${proof.displayName}`}
                    onClick={async () => {
                      const bytes = await onGetProofBytes(proof);
                      triggerBlobDownload(
                        proof.displayName,
                        bytes,
                        proof.mimeType
                      );
                    }}
                    className="min-w-[44px] min-h-[44px] rounded-full fv-btn-secondary inline-flex items-center justify-center"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${proof.displayName}`}
                    onClick={() => void onRemoveProof(proof.id)}
                    className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--fv-red-soft)",
                      color: "var(--fv-red)",
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ))}
          </div>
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
            className="min-h-[44px] px-4 rounded-full text-xs font-semibold"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            Delete Deal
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
              className="min-h-[44px] px-4 rounded-full text-xs font-bold"
              style={{
                backgroundColor: "var(--fv-red)",
                color: "#FFFFFF",
              }}
            >
              Confirm Delete
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
