import { StrKey } from "@stellar/stellar-sdk";
import { NETWORK, USDC } from "@/lib/config";
import { giftsFor, summarize, type HorizonClaimableBalance } from "@/lib/gifts";
import { buildClaimTx } from "@/lib/tx";
import { fail, json, readJson, errorResponse } from "@/lib/server/http";
import { horizon, loadAccountOrNull, operatorKeypair, usdcBalance } from "@/lib/server/operator";
import { clientIp, rateLimited } from "@/lib/server/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Release day. Builds the one transaction that opens the wallet (zero XLM,
 * reserves sponsored by the operator), adds the USDC trustline and claims
 * every gift that has unlocked. Operator-signed; the wallet co-signs.
 */
export async function POST(req: Request) {
  try {
    if (rateLimited(`claim:${clientIp(req)}`, 20, 60 * 60 * 1000)) return fail("Too many tries. Wait a bit.", 429);
    const { publicKey } = await readJson<{ publicKey?: string }>(req);
    if (!publicKey || !StrKey.isValidEd25519PublicKey(publicKey)) return fail("publicKey must be a G... key.");

    const url = `${NETWORK.horizonUrl}/claimable_balances?claimant=${publicKey}&asset=${USDC.code}:${USDC.issuer}&limit=50`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return fail(`Horizon returned ${res.status}.`, 502);
    const records = ((await res.json()) as { _embedded?: { records?: HorizonClaimableBalance[] } })._embedded?.records ?? [];
    const gifts = giftsFor(publicKey, records, Math.floor(Date.now() / 1000));
    const s = summarize(gifts);
    if (s.readyIds.length === 0) {
      return fail(gifts.length ? "Your money is still locked until your release time." : "No money is waiting for this wallet.", 409, {
        nextUnlock: s.nextUnlock,
      });
    }

    const kp = operatorKeypair();
    const [operator, recipient] = await Promise.all([horizon().loadAccount(kp.publicKey()), loadAccountOrNull(publicKey)]);
    const tx = buildClaimTx({
      operator,
      recipient: publicKey,
      balanceIds: s.readyIds.slice(0, 20),
      recipientExists: recipient !== null,
      hasTrustline: usdcBalance(recipient) !== null,
    });
    tx.sign(kp);
    return json({ xdr: tx.toXDR(), operator: kp.publicKey(), claiming: s.readyTotal, gifts: s.readyIds.length });
  } catch (e) {
    return errorResponse(e);
  }
}
