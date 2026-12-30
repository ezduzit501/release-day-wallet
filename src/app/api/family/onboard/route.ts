import { StrKey } from "@stellar/stellar-sdk";
import { DEMO_FAMILY_USDC, DEMO_FAMILY_XLM } from "@/lib/config";
import { toStroops } from "@/lib/gifts";
import { buildFamilyOnboardTx } from "@/lib/tx";
import { fail, json, readJson, errorResponse } from "@/lib/server/http";
import { horizon, loadAccountOrNull, operatorKeypair, usdcBalance } from "@/lib/server/operator";
import { clientIp, rateLimited } from "@/lib/server/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Demo only. Opens a testnet "family" account with a little XLM and 30
 * testnet USDC, so a judge can play the family role without a wallet.
 * Returns an operator-signed transaction; the browser adds the family key's
 * signature (needed for its USDC trustline) and relays it via /api/submit.
 */
export async function POST(req: Request) {
  try {
    if (rateLimited(`onboard:${clientIp(req)}`, 6, 60 * 60 * 1000)) {
      return fail("Demo limit reached for now. Try again in an hour.", 429);
    }
    const { publicKey } = await readJson<{ publicKey?: string }>(req);
    if (!publicKey || !StrKey.isValidEd25519PublicKey(publicKey)) return fail("publicKey must be a G... key.");
    if (await loadAccountOrNull(publicKey)) return fail("That family account already exists.", 409);

    const kp = operatorKeypair();
    const operator = await horizon().loadAccount(kp.publicKey());
    const balance = usdcBalance(operator);
    if (!balance || toStroops(balance) < toStroops(DEMO_FAMILY_USDC)) {
      return fail("The demo treasury is out of testnet USDC. The operator needs to run setup again.", 503);
    }
    const tx = buildFamilyOnboardTx({ operator, family: publicKey, xlm: DEMO_FAMILY_XLM, usdc: DEMO_FAMILY_USDC });
    tx.sign(kp);
    return json({ xdr: tx.toXDR(), operator: kp.publicKey() });
  } catch (e) {
    return errorResponse(e);
  }
}
