import type { Deal, ProofFileRecord, SkinBannerVariant } from "./types";

// Valid 1x1 transparent PNG fallback when Canvas API is unavailable
const FALLBACK_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const VARIANT_PALETTE: Record<
  SkinBannerVariant,
  { start: string; mid: string; end: string; glow: string }
> = {
  "skin-1": {
    start: "#0F172A",
    mid: "#1E1B4B",
    end: "#090D16",
    glow: "rgba(99, 102, 241, 0.55)",
  },
  "skin-2": {
    start: "#1A101E",
    mid: "#2B1712",
    end: "#0D0B10",
    glow: "rgba(245, 158, 11, 0.55)",
  },
  "skin-3": {
    start: "#0B1928",
    mid: "#1D1538",
    end: "#090B12",
    glow: "rgba(14, 165, 233, 0.55)",
  },
};

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return new Uint8Array();
  const base64 = dataUrl.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read proof file."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("File read failed."));
    reader.readAsDataURL(file);
  });
}

export async function generateDemoProofPng(
  deal: Pick<
    Deal,
    "dealCode" | "currentRank" | "peakRank" | "highlightNote" | "bannerVariant" | "flags"
  >,
  proof?: Pick<ProofFileRecord, "category" | "displayName" | "dataUrl">
): Promise<Uint8Array> {
  if (proof?.dataUrl) {
    return dataUrlToBytes(proof.dataUrl);
  }
  if (typeof document === "undefined") {
    return FALLBACK_PNG_BYTES;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return FALLBACK_PNG_BYTES;
  }

  const palette = VARIANT_PALETTE[deal.bannerVariant];
  const gradient = ctx.createLinearGradient(0, 0, 1200, 675);
  gradient.addColorStop(0, palette.start);
  gradient.addColorStop(0.55, palette.mid);
  gradient.addColorStop(1, palette.end);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 675);

  const glow = ctx.createRadialGradient(260, 180, 20, 260, 180, 520);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 675);

  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `${deal.dealCode}  •  ${proof?.displayName ?? "Skin Showcase"}`,
    72,
    108
  );

  ctx.fillStyle = "#9FE870";
  ctx.font = "800 62px system-ui, -apple-system, sans-serif";
  ctx.fillText(deal.currentRank, 72, 265);

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "600 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Peak ${deal.peakRank}`, 72, 322);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 38px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    (deal.highlightNote || "Valorant Account Showcase").slice(0, 56),
    72,
    430
  );

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = "600 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `WTR: ${deal.flags.wtr ? "Yes" : "No"}   |   Receipts: ${deal.flags.receipts ? "Yes" : "No"}   |   Clean Premier: ${deal.flags.cleanPremier ? "Yes" : "No"}`,
    72,
    560
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) {
    return FALLBACK_PNG_BYTES;
  }
  return new Uint8Array(await blob.arrayBuffer());
}
