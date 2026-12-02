import type { Metadata } from "next";
import { DemoWorkspace } from "@/components/demo/DemoWorkspace";

export const metadata: Metadata = {
  title: "Demo Sandbox",
  description:
    "Interactive browser-only FlipVault demo workspace with pre-seeded synthetic Valorant accounts.",
};

export default function DemoPage() {
  return <DemoWorkspace />;
}
