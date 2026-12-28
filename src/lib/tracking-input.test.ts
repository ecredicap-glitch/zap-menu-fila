import { describe, expect, it } from "vitest";
import { parseTrackingInput } from "./tracking-input";

describe("parseTrackingInput", () => {
  it("accepts a tracking token or a received link", () => {
    expect(parseTrackingInput("  pedido-123  ")).toBe("pedido-123");
    expect(parseTrackingInput("https://example.com/acompanhar?token=pedido-123")).toBe(
      "pedido-123",
    );
  });
  it("rejects empty input and links without a token", () => {
    expect(parseTrackingInput(" ")).toBeNull();
    expect(parseTrackingInput("https://example.com/acompanhar")).toBeNull();
    expect(parseTrackingInput("x".repeat(201))).toBeNull();
  });
});
