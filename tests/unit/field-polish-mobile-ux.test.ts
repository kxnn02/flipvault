import { describe, expect, it } from "vitest";
import {
  buildWorkspaceUrl,
  formatProofRemainingTime,
  parseWorkspaceUrlState,
  safeExternalHref,
} from "@/lib/domain/format";

describe("Field Polish #03: URL sync, expiry countdown, and safe external links", () => {
  it("parses and builds workspace tab/deal URL query params safely", () => {
    expect(parseWorkspaceUrlState("")).toEqual({ tab: "stock", dealId: null });
    expect(parseWorkspaceUrlState("?tab=history&deal=fv-015")).toEqual({
      tab: "history",
      dealId: "fv-015",
    });
    expect(parseWorkspaceUrlState("?tab=invalid&deal=%20%20")).toEqual({
      tab: "stock",
      dealId: null,
    });

    expect(buildWorkspaceUrl("/demo", "stock", null)).toBe("/demo");
    expect(buildWorkspaceUrl("/demo", "overview", null)).toBe(
      "/demo?tab=overview"
    );
    expect(buildWorkspaceUrl("/app", "stock", "fv-012")).toBe(
      "/app?tab=stock&deal=fv-012"
    );
    expect(buildWorkspaceUrl("/app", "history", "fv-015")).toBe(
      "/app?tab=history&deal=fv-015"
    );
  });

  it("formats dynamic remaining hours on /p/[token] accurately", () => {
    const now = new Date("2026-04-10T12:00:00.000Z");

    expect(
      formatProofRemainingTime("2026-04-11T12:00:00.000Z", now)
    ).toBe("Expires in 24h");
    expect(
      formatProofRemainingTime("2026-04-11T06:30:00.000Z", now)
    ).toBe("Expires in 18h");
    expect(
      formatProofRemainingTime("2026-04-10T12:45:00.000Z", now)
    ).toBe("<1h left");
    expect(
      formatProofRemainingTime("2026-04-10T11:59:00.000Z", now)
    ).toBe("Expired");
  });

  it("validates http(s) URLs and rejects javascript:, data:, and malformed links", () => {
    expect(safeExternalHref("https://fb.com/og.seller")).toBe(
      "https://fb.com/og.seller"
    );
    expect(safeExternalHref("  http://facebook.com/profile/123  ")).toBe(
      "http://facebook.com/profile/123"
    );
    expect(safeExternalHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("JAVASCRIPT:void(0)")).toBeNull();
    expect(safeExternalHref("data:text/html,<h1>x</h1>")).toBeNull();
    expect(safeExternalHref("not-a-url")).toBeNull();
    expect(safeExternalHref("")).toBeNull();
  });
});
