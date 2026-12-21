export function parseTrackingInput(input: string): string | null {
  let value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value).searchParams.get("token")?.trim() ?? "";
    } catch {
      return null;
    }
  }
  return value && value.length <= 200 ? value : null;
}
