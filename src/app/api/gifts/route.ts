import { StrKey } from "@stellar/stellar-sdk";
import { NETWORK, USDC } from "@/lib/config";
import { giftsFor, summarize, type HorizonClaimableBalance } from "@/lib/gifts";
import { fail, json, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gifts waiting for a wallet, and whether each can be claimed yet. Read-only. */
export async function GET(req: Request) {
  const account = new URL(req.url).searchParams.get("account") ?? "";
  if (!StrKey.isValidEd25519PublicKey(account)) return fail("account must be a Stellar public key (G...).");
  try {
    const url = `${NETWORK.horizonUrl}/claimable_balances?claimant=${account}&asset=${USDC.code}:${USDC.issuer}&limit=50`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return fail(`Horizon returned ${res.status}.`, 502);
    const body = (await res.json()) as { _embedded?: { records?: HorizonClaimableBalance[] } };
    const now = Math.floor(Date.now() / 1000);
    const gifts = giftsFor(account, body._embedded?.records ?? [], now);
    return json({ account, now, gifts, ...summarize(gifts) });
  } catch (e) {
    return errorResponse(e);
  }
}
