import { describe, expect, it } from "vitest";
import { USDC } from "@/lib/config";
import { fromStroops, giftsFor, predicateHolds, summarize, sumAmounts, toStroops, unlockTime, usd, type HorizonClaimableBalance } from "@/lib/gifts";

const ME = "GME";
const FAM = "GFAM";
const asset = `${USDC.code}:${USDC.issuer}`;
const iso = (t: number) => new Date(t * 1000).toISOString();
const lockedUntil = (t: number) => ({ not: { abs_before: iso(t), abs_before_epoch: String(t) } });

const rec = (id: string, amount: string, t: number): HorizonClaimableBalance => ({
  id,
  asset,
  amount,
  sponsor: FAM,
  claimants: [
    { destination: ME, predicate: lockedUntil(t) },
    { destination: FAM, predicate: lockedUntil(t + 90 * 86400) },
  ],
});

describe("predicates", () => {
  it("not(abs_before t) holds only at or after t", () => {
    expect(predicateHolds(lockedUntil(100), 99)).toBe(false);
    expect(predicateHolds(lockedUntil(100), 100)).toBe(true);
    expect(unlockTime(lockedUntil(100))).toBe(100);
  });
  it("handles unconditional, and, or", () => {
    expect(predicateHolds({ unconditional: true }, 0)).toBe(true);
    expect(predicateHolds({ and: [{ unconditional: true }, lockedUntil(10)] }, 5)).toBe(false);
    expect(predicateHolds({ or: [{ unconditional: true }, lockedUntil(10)] }, 5)).toBe(true);
  });
  it("treats relative predicates as not claimable (unknown creation time)", () => {
    expect(predicateHolds({ rel_before: "60" }, 0)).toBe(false);
  });
});

describe("gifts for a wallet", () => {
  const records = [rec("b", "10.0000000", 200), rec("a", "25.0000000", 100), { ...rec("x", "5", 0), asset: "XLM:native" }];
  it("keeps only USDC gifts for this wallet, soonest first", () => {
    const g = giftsFor(ME, records, 150);
    expect(g.map((x) => x.id)).toEqual(["a", "b"]);
    expect(g[0].claimableNow).toBe(true);
    expect(g[1].claimableNow).toBe(false);
  });
  it("summarizes what's ready and what's locked", () => {
    const s = summarize(giftsFor(ME, records, 150));
    expect(s.readyTotal).toBe("25.0000000");
    expect(s.lockedTotal).toBe("10.0000000");
    expect(s.readyIds).toEqual(["a"]);
    expect(s.nextUnlock).toBe(200);
  });
  it("ignores gifts meant for someone else", () => expect(giftsFor("GOTHER", records, 150)).toEqual([]));
});

describe("money math", () => {
  it("adds 7-decimal amounts exactly", () => expect(sumAmounts(["0.1", "0.2", "29.7000000"])).toBe("30.0000000"));
  it("converts stroops both ways", () => expect(fromStroops(toStroops("6.0000001"))).toBe("6.0000001"));
  it("formats dollars", () => {
    expect(usd("25.0000000")).toBe("$25.00");
    expect(usd("1234.565")).toBe("$1,234.57");
    expect(usd(null)).toBe("$0.00");
  });
  it("rejects malformed amounts", () => expect(() => toStroops("1e5")).toThrow());
});
