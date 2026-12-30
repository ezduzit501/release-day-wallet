/**
 * Transaction builders and the client-side safety check.
 *
 * Pattern used everywhere: the server (the "operator", which pays fees and
 * reserves) builds a transaction, signs it, and hands back the XDR. The
 * browser runs `assertSafeToCosign` on it before adding the user's signature,
 * so a compromised server can't trick a wallet into signing a payment out.
 */
import {
  Account,
  Claimant,
  Operation,
  Transaction,
  TransactionBuilder,
  FeeBumpTransaction,
  Memo,
  xdr,
  type Horizon,
} from "@stellar/stellar-sdk";
import { NETWORK, RECLAIM_AFTER_SECONDS, USDC } from "./config";

export const BASE_FEE = "1000"; // stroops per op; generous so testnet surges don't stall the demo
export const TX_TIMEOUT_SECONDS = 300;

type Src = Account | Horizon.AccountResponse;

/** Recipient may claim at or after releaseAt; family may take it back 90 days later. */
export function giftClaimants(recipient: string, family: string, releaseAt: number): Claimant[] {
  const notBefore = (t: number) => Claimant.predicateNot(Claimant.predicateBeforeAbsoluteTime(String(t)));
  return [
    new Claimant(recipient, notBefore(releaseAt)),
    new Claimant(family, notBefore(releaseAt + RECLAIM_AFTER_SECONDS)),
  ];
}

export function buildGiftTx(p: {
  family: Src;
  recipient: string;
  amount: string;
  releaseAt: number;
}): Transaction {
  return new TransactionBuilder(p.family, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(
      Operation.createClaimableBalance({
        asset: USDC,
        amount: p.amount,
        claimants: giftClaimants(p.recipient, p.family.accountId(), p.releaseAt),
      }),
    )
    .addMemo(Memo.text("Release Day gift"))
    .setTimeout(TX_TIMEOUT_SECONDS)
    .build();
}

/**
 * Demo only: the operator opens a funded testnet "family" account so judges
 * don't need their own wallet. In production the family pays from any
 * Stellar wallet (the gift is a single create-claimable-balance operation).
 */
export function buildFamilyOnboardTx(p: {
  operator: Src;
  family: string;
  xlm: string;
  usdc: string;
}): Transaction {
  return new TransactionBuilder(p.operator, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.createAccount({ destination: p.family, startingBalance: p.xlm }))
    .addOperation(Operation.changeTrust({ asset: USDC, source: p.family }))
    .addOperation(Operation.payment({ destination: p.family, asset: USDC, amount: p.usdc }))
    .setTimeout(TX_TIMEOUT_SECONDS)
    .build();
}

/**
 * Release day. If the wallet doesn't exist yet, the operator creates it with
 * zero XLM and sponsors its reserves (CAP-33), adds the USDC trustline, then
 * the wallet claims every gift. The operator is the source, so it pays fees.
 */
export function buildClaimTx(p: {
  operator: Src;
  recipient: string;
  balanceIds: string[];
  recipientExists: boolean;
  hasTrustline: boolean;
}): Transaction {
  if (p.balanceIds.length === 0) throw new Error("Nothing to claim.");
  if (p.balanceIds.length > 20) throw new Error("Too many gifts in one claim.");
  const b = new TransactionBuilder(p.operator, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase });
  const needsSponsorship = !p.recipientExists || !p.hasTrustline;
  if (needsSponsorship) {
    b.addOperation(Operation.beginSponsoringFutureReserves({ sponsoredId: p.recipient }));
    if (!p.recipientExists) {
      b.addOperation(Operation.createAccount({ destination: p.recipient, startingBalance: "0" }));
    }
    if (!p.hasTrustline) {
      b.addOperation(Operation.changeTrust({ asset: USDC, source: p.recipient }));
    }
    b.addOperation(Operation.endSponsoringFutureReserves({ source: p.recipient }));
  }
  for (const balanceId of p.balanceIds) {
    b.addOperation(Operation.claimClaimableBalance({ balanceId, source: p.recipient }));
  }
  return b.setTimeout(TX_TIMEOUT_SECONDS).build();
}

export type CosignRules = {
  /** The key the browser is about to sign with. */
  signer: string;
  /** The account that must be the transaction source (pays the fee). */
  operator: string;
  /** Operation types the signer's account may appear in as source. */
  allowedForSigner: ReadonlyArray<string>;
};

/**
 * Throws unless every operation that acts on the signer's account is on the
 * allow-list, no trustline other than USDC is touched, and the transaction is
 * for the right network with the operator paying the fee.
 */
export function assertSafeToCosign(xdrB64: string, rules: CosignRules): Transaction {
  const parsed = TransactionBuilder.fromXDR(xdrB64, NETWORK.passphrase);
  if (parsed instanceof FeeBumpTransaction) throw new Error("Unexpected fee-bump envelope.");
  const tx = parsed as Transaction;
  // The XDR carries no network; parsing with the testnet passphrase binds any signature we add to testnet.
  if (tx.source !== rules.operator) throw new Error("The fee payer isn't Release Day's operator.");
  if (tx.source === rules.signer) throw new Error("Your wallet must not be the fee payer.");
  for (const op of tx.operations) {
    const opSource = op.source ?? tx.source;
    if (opSource !== rules.signer) continue;
    if (!rules.allowedForSigner.includes(op.type)) {
      throw new Error(`Refusing to sign: operation "${op.type}" would act on your wallet.`);
    }
    if (op.type === "changeTrust") {
      const line = (op as Operation.ChangeTrust).line;
      if (!("code" in line) || line.code !== USDC.code || line.issuer !== USDC.issuer) {
        throw new Error("Refusing to sign: trustline is not testnet USDC.");
      }
      if ((op as Operation.ChangeTrust).limit === "0.0000000") throw new Error("Refusing to sign: trustline removal.");
    }
  }
  return tx;
}

export const CLAIM_SIGNER_OPS = ["changeTrust", "endSponsoringFutureReserves", "claimClaimableBalance"] as const;
export const FAMILY_ONBOARD_SIGNER_OPS = ["changeTrust"] as const;

/** Claimable balance IDs as Horizon prints them (hex, 72 chars incl. type). */
export function isBalanceId(id: string): boolean {
  return /^[0-9a-f]{72}$/.test(id);
}

/** The balance ID a create-claimable-balance op will produce (op index 0). */
export function predictBalanceId(tx: Transaction, opIndex = 0): string {
  return tx.getClaimableBalanceId(opIndex);
}

export { xdr };
