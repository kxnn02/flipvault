const phpCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function formatPhp(amount: number): string {
  const whole = Math.trunc(amount);
  return phpCurrencyFormatter.format(whole);
}

export function formatSignedPhp(amount: number): string {
  const whole = Math.trunc(amount);
  if (whole > 0) {
    return `+${formatPhp(whole)}`;
  }
  if (whole < 0) {
    return `-${formatPhp(Math.abs(whole))}`;
  }
  return formatPhp(0);
}

export function maskUsername(username: string): string {
  const trimmed = username.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
}

export function parseWholePhp(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

export function sanitizeInt(value: number, min = 0): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.trunc(value));
}

export function formatDealCode(seq: number): string {
  return `FV-${String(seq).padStart(3, "0")}`;
}
