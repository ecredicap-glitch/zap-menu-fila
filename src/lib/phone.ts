function normalizeBrDigits(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length === 13 && digits[4] === "9") {
    return digits.slice(0, 4) + digits.slice(5);
  }
  return digits;
}

export function samePhone(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const na = normalizeBrDigits(a);
  const nb = normalizeBrDigits(b);
  return na.length >= 10 && na === nb;
}
