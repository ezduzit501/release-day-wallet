import { FeeBumpTransaction, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { NETWORK, USDC } from "@/lib/config";
import { fail, json, readJson, errorResponse } from "@/lib/server/http";
import { horizon, horizonErrorMessage, operatorKeypair } from "@/lib/server/operator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Relays a fully signed transaction to Stellar. Only Release Day's own
 * transaction shapes are accepted: ones the operator pays for, or a family
 * gift (USDC claimable balances only).
 */
export async function POST(req: Request) {
  try {
    const { xdr } = await readJson<{ xdr?: string }>(req);
    if (typeof xdr !== "string" || xdr.length > 12_000) return fail("Send { xdr } with a signed transaction.");
    let tx: Transaction;
    try {
      const parsed = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
      if (parsed instanceof FeeBumpTransaction) return fail("Fee-bump envelopes are not accepted here.");
      tx = parsed as Transaction;
    } catch {
      return fail("That isn't a valid testnet transaction.");
    }
    const operator = operatorKeypair().publicKey();
    const isGift =
      tx.operations.length > 0 &&
      tx.operations.every(
        (op) =>
          op.type === "createClaimableBalance" &&
          "code" in op.asset &&
          op.asset.code === USDC.code &&
          op.asset.issuer === USDC.issuer,
      );
    if (tx.source !== operator && !isGift) return fail("Only Release Day transactions can be relayed.", 403);
    try {
      const res = await horizon().submitTransaction(tx);
      return json({ hash: res.hash, ledger: res.ledger, successful: res.successful });
    } catch (e) {
      return fail(horizonErrorMessage(e), 422);
    }
  } catch (e) {
    return errorResponse(e);
  }
}
