import { describe, expect, it } from "vitest";
import { getMerchant, MERCHANTS, passCode } from "@/lib/merchants";
import { MAX_GIFT_USDC } from "@/lib/config";

describe("demo merchants", () => {
  it("have unique ids and two-decimal prices", () => {
    expect(new Set(MERCHANTS.map((m) => m.id)).size).toBe(MERCHANTS.length);
    for (const m of MERCHANTS) expect(m.price).toMatch(/^\d+\.\d{2}$/);
  });
  it("can all be bought with one demo gift", () => {
    const total = MERCHANTS.reduce((s, m) => s + Number(m.price), 0);
    expect(total).toBeLessThanOrEqual(MAX_GIFT_USDC);
  });
  it("looks up by id", () => {
    expect(getMerchant("transit")?.name).toBe("Northline Transit");
    expect(getMerchant("nope")).toBeUndefined();
  });
  it("derives a readable pass code from the settlement hash", () => {
    expect(passCode("abcd" + "0".repeat(56) + "1234", "transit")).toBe("TR-ABCD-1234");
  });
});
