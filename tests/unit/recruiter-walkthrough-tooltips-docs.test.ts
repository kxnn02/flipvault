import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEMO_WALKTHROUGH_DISMISSED_KEY,
  isDemoWalkthroughDismissed,
  setDemoWalkthroughDismissed,
} from "@/components/demo/DemoWalkthroughStrip";
import { JARGON_DEFINITIONS } from "@/components/workspace/JargonTooltip";
import {
  createDemoWorkspaceRepository,
  DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY,
} from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Ticket 07: /demo walkthrough, jargon tooltips, / GitHub link & README diagram", () => {
  it("persists demo walkthrough dismissal and restores it on resetDemo()", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({ storage });

    expect(isDemoWalkthroughDismissed(storage)).toBe(false);

    setDemoWalkthroughDismissed(true, storage);
    expect(storage.getItem(DEMO_WALKTHROUGH_DISMISSED_KEY)).toBe("1");
    expect(isDemoWalkthroughDismissed(storage)).toBe(true);

    repo.resetDemo();
    expect(storage.getItem(DEMO_WALKTHROUGH_DISMISSED_KEY)).toBeNull();
    expect(isDemoWalkthroughDismissed(storage)).toBe(false);
  });

  it("strictly gates DemoWalkthroughStrip to demo mode in WorkspaceApp", () => {
    const source = readRepoFile("src/components/workspace/WorkspaceApp.tsx");
    expect(source).toContain('controller.mode === "demo" && !walkthroughDismissed');
    expect(source).toContain("<DemoWalkthroughStrip");
    expect(source).toContain("setDemoWalkthroughDismissed(false)");
  });

  it("defines plain-English jargon tooltips for WTR, MM, and Clean Premier with accessible popover semantics", () => {
    expect(JARGON_DEFINITIONS.wtr.term).toBe("WTR");
    expect(JARGON_DEFINITIONS.wtr.explanation.toLowerCase()).toContain(
      "welcome to riot"
    );
    expect(JARGON_DEFINITIONS.mm.term).toBe("MM");
    expect(JARGON_DEFINITIONS.mm.explanation.toLowerCase()).toContain(
      "middleman"
    );
    expect(JARGON_DEFINITIONS.cleanPremier.term).toBe("Clean Premier");
    expect(JARGON_DEFINITIONS.cleanPremier.explanation.toLowerCase()).toContain(
      "no phone linked"
    );

    const tooltipSource = readRepoFile(
      "src/components/workspace/JargonTooltip.tsx"
    );
    expect(tooltipSource).toContain('role="tooltip"');
    expect(tooltipSource).toContain("aria-describedby={open ? tooltipId : undefined}");
    expect(tooltipSource).toContain("aria-expanded={open}");
    expect(tooltipSource).toContain('event.key === "Escape"');
    expect(tooltipSource).toContain("pointerdown");
  });

  it("consolidates shared walkthrough key, verification flag metadata, and defined design tokens", () => {
    expect(DEMO_WALKTHROUGH_DISMISSED_KEY).toBe(
      DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY
    );
    const stripSource = readRepoFile(
      "src/components/demo/DemoWalkthroughStrip.tsx"
    );
    expect(stripSource).toContain("DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY");
    expect(stripSource).not.toContain(
      '"flipvault:demo:walkthrough-dismissed:v1"'
    );

    const sharedSource = readRepoFile("src/components/workspace/shared.tsx");
    const publicProofSource = readRepoFile("src/app/p/[token]/page.tsx");
    expect(sharedSource).toContain("VERIFICATION_FLAG_ITEMS");
    expect(publicProofSource).toContain("VERIFICATION_FLAG_ITEMS");

    const tooltipSource = readRepoFile(
      "src/components/workspace/JargonTooltip.tsx"
    );
    expect(tooltipSource).toContain("min-w-[44px] min-h-[44px]");
    expect(tooltipSource).toContain("var(--fv-border)");
    expect(tooltipSource).not.toContain("--fv-border-strong");
    expect(tooltipSource).toContain("onPointerEnter");
    expect(tooltipSource).toContain("onPointerLeave");

    const dealDetailSource = readRepoFile(
      "src/components/workspace/DealDetailView.tsx"
    );
    expect(dealDetailSource).not.toContain("var(--fv-accent)");
    expect(dealDetailSource).not.toContain("var(--fv-accent-ink)");
    expect(dealDetailSource).not.toContain("var(--fv-surface-subtle)");
    expect(dealDetailSource).not.toContain("var(--fv-text-muted)");
    expect(dealDetailSource).not.toContain("fv-num");

    const historySource = readRepoFile(
      "src/components/workspace/HistoryView.tsx"
    );
    expect(historySource).not.toMatch(/(?<!--)fv-fg\b/);
    expect(historySource).toContain('color: "var(--fv-fg)"');
    expect(historySource).toContain("history-rollup-fees");
  });

  it("wires JargonTooltip into Quick Add, Deal Detail, and /p/[token]", () => {
    const sharedSource = readRepoFile("src/components/workspace/shared.tsx");
    const quickAddSource = readRepoFile(
      "src/components/workspace/QuickAddSheet.tsx"
    );
    const dealDetailSource = readRepoFile(
      "src/components/workspace/DealDetailView.tsx"
    );
    const publicProofSource = readRepoFile("src/app/p/[token]/page.tsx");

    expect(sharedSource).toContain("<JargonTooltip");
    expect(quickAddSource).toContain('<JargonTooltip term="mm"');
    expect(dealDetailSource).toContain("<JargonTooltip");
    expect(publicProofSource).toContain("<JargonTooltip");
  });

  it("renders a safe external GitHub repository link on the / entry page", () => {
    const entrySource = readRepoFile("src/app/page.tsx");
    expect(entrySource).toContain("https://github.com/kxnn02/flipvault");
    expect(entrySource).toContain('target="_blank"');
    expect(entrySource).toContain('rel="noopener noreferrer"');
    expect(entrySource).toContain('data-testid="entry-github-link"');
  });

  it("includes a Mermaid architecture diagram in README.md without an Engineering Highlights prose section", () => {
    const readme = readRepoFile("README.md");
    expect(readme).toContain("```mermaid");
    expect(readme).toContain("DemoWorkspaceRepository");
    expect(readme).toContain("NeonWorkspaceRepository");
    expect(readme).toContain("/p/[token]");
    expect(readme).not.toContain("Engineering Highlights & Trade-offs");
  });
});
