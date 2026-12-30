/** Exact 7-decimal money math (Stellar amounts), no floats, no SDK import. */

/** Sum of decimal strings with 7 places, without float drift. */
export function sumAmounts(amounts: string[]): string {
  let stroops = 0n;
  for (const a of amounts) stroops += toStroops(a);
  return fromStroops(stroops);
}

export function toStroops(amount: string): bigint {
  if (!/^\d+(\.\d{1,7})?$/.test(amount)) throw new Error(`Bad amount: ${amount}`);
  const [whole, frac = ""] = amount.split(".");
  return BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0"));
}

export function fromStroops(stroops: bigint): string {
  const whole = stroops / 10_000_000n;
  const frac = (stroops % 10_000_000n).toString().padStart(7, "0");
  return `${whole}.${frac}`;
}

/** "25.0000000" -> "$25.00" */
export function usd(amount: string | null | undefined): string {
  if (!amount) return "$0.00";
  const cents = (toStroops(amount) + 50_000n) / 100_000n;
  const dollars = cents / 100n;
  const rest = (cents % 100n).toString().padStart(2, "0");
  return `$${dollars.toLocaleString("en-US")}.${rest}`;
}

