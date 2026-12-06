import { expect, test } from "@playwright/test";

test.describe("Field Polish #04 — Live Security Headers & Proxy Allowlist", () => {
  test("serves security headers with zero CSP errors and blocks unused auth proxy routes", async ({
    page,
    request,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && /content security policy/i.test(msg.text())) {
        errors.push(msg.text());
      }
    });

    const response = await page.goto("/demo", { waitUntil: "networkidle" });
    expect(response).not.toBeNull();
    const headers = response!.headers();
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(errors).toEqual([]);

    const blocked = await request.post("/api/auth/sign-up/email", {
      data: { email: "x@test.local", password: "nope" },
    });
    expect(blocked.status()).toBe(400);
  });
});
