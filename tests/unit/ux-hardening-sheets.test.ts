import { describe, expect, it } from "vitest";
import { formatSoldToastMessage } from "@/lib/domain/format";

describe("formatSoldToastMessage", () => {
  it("formats positive realized profit with a plus sign", () => {
    expect(formatSoldToastMessage("FV-015", 520)).toBe(
      "Sold FV-015 · +₱520 net"
    );
  });

  it("formats negative realized profit with a minus sign", () => {
    expect(formatSoldToastMessage("FV-015", -120)).toBe(
      "Sold FV-015 · -₱120 net"
    );
  });

  it("formats break-even zero profit without a sign", () => {
    expect(formatSoldToastMessage("FV-015", 0)).toBe("Sold FV-015 · ₱0 net");
  });
});
