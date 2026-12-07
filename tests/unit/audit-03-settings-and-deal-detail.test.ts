import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SettingsView } from "@/components/workspace/SettingsView";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

describe("Ticket #03: Settings Proof Storage Meter progressbar semantics", () => {
  it("exposes role=progressbar with aria-label and aria-value attributes on the storage meter", () => {
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const html = renderToStaticMarkup(
      createElement(SettingsView, {
        mode: "demo",
        snapshot,
        storageUsedBytes: 1_073_741_824, // 1 GB of 5 GB = 20%
        onSaveSettings: async () => {},
        onNotify: () => {},
        onResetDemo: async () => {},
      })
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-label="Proof storage usage"');
    expect(html).toContain('aria-valuenow="20"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
  });
});
