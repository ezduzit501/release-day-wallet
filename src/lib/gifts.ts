/**
 * Reading gifts (claimable balances) the way Horizon returns them, and
 * deciding which can be claimed right now. Pure functions, no network.
 */
import { USDC } from "./config";
import { sumAmounts } from "./money";

export { fromStroops, sumAmounts, toStroops, usd } from "./money";

export type HorizonPredicate = {
  unconditional?: boolean;
  and?: HorizonPredicate[];
  or?: HorizonPredicate[];
  not?: HorizonPredicate;
  abs_before?: string;
  abs_before_epoch?: string;
  rel_before?: string;
};

export type HorizonClaimableBalance = {
  id: string;
  asset: string;
  amount: string;
  sponsor?: string;
  last_modified_time?: string | null;
  claimants: { destination: string; predicate: HorizonPredicate }[];
};

export type Gift = {
  id: string;
  amount: string;
  sponsor: string | null;
  /** Unix seconds when it becomes claimable, or null if no simple unlock time. */
  unlockAt: number | null;
  claimableNow: boolean;
};

function absBefore(p: HorizonPredicate): number | null {
  if (p.abs_before_epoch !== undefined) return Number(p.abs_before_epoch);
  if (p.abs_before !== undefined) return Math.floor(Date.parse(p.abs_before) / 1000);
  return null;
}

/** Evaluates a predicate at `now`. Relative predicates need the creation time, which we don't track, so they evaluate false. */
export function predicateHolds(p: HorizonPredicate, now: number): boolean {
  if (p.unconditional) return true;
  if (p.and) return p.and.every((q) => predicateHolds(q, now));
  if (p.or) return p.or.some((q) => predicateHolds(q, now));
  if (p.not) return !predicateHolds(p.not, now);
  const t = absBefore(p);
  if (t !== null) return now < t;
  return false;
}

/** For the shape Release Day creates, not(abs_before t), returns t. */
export function unlockTime(p: HorizonPredicate): number | null {
  if (p.unconditional) return 0;
  if (p.not && !p.not.not && !p.not.and && !p.not.or) return absBefore(p.not);
  return null;
}

export function isUsdc(asset: string): boolean {
  return asset === `${USDC.code}:${USDC.issuer}`;
}

export function giftsFor(account: string, records: HorizonClaimableBalance[], now: number): Gift[] {
  const out: Gift[] = [];
  for (const r of records) {
    if (!isUsdc(r.asset)) continue;
    const mine = r.claimants.find((c) => c.destination === account);
    if (!mine) continue;
    out.push({
      id: r.id,
      amount: r.amount,
      sponsor: r.sponsor ?? null,
      unlockAt: unlockTime(mine.predicate),
      claimableNow: predicateHolds(mine.predicate, now),
    });
  }
  return out.sort((a, b) => (a.unlockAt ?? 0) - (b.unlockAt ?? 0));
}

export function summarize(gifts: Gift[]) {
  const ready = gifts.filter((g) => g.claimableNow);
  const locked = gifts.filter((g) => !g.claimableNow);
  const nextUnlock = locked.map((g) => g.unlockAt).filter((t): t is number => t !== null).sort((a, b) => a - b)[0] ?? null;
  return {
    readyTotal: sumAmounts(ready.map((g) => g.amount)),
    lockedTotal: sumAmounts(locked.map((g) => g.amount)),
    readyIds: ready.map((g) => g.id),
    nextUnlock,
  };
}
