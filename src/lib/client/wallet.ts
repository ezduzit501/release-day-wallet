"use client";
/**
 * Browser-side wallet helpers. Secret keys never leave the browser: the
 * server only ever sees public keys and transactions to co-sign or relay.
 */
import { Horizon, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { Mppx, stellar } from "@stellar/mpp/charge/client";
import { Receipt } from "mppx";
import { NETWORK, USDC } from "../config";
import { assertSafeToCosign, buildGiftTx, CLAIM_SIGNER_OPS, FAMILY_ONBOARD_SIGNER_OPS } from "../tx";

export const horizon = () => new Horizon.Server(NETWORK.horizonUrl);

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status}).`), { status: res.status, data });
  return data;
}

export async function submit(xdr: string): Promise<{ hash: string; ledger: number }> {
  return post("/api/submit", { xdr });
}

export type Balances = { exists: boolean; usdc: string | null; xlm: string | null };

export async function balances(account: string): Promise<Balances> {
  try {
    const a = await horizon().loadAccount(account);
    const usdc = a.balances.find(
      (b) => "asset_code" in b && b.asset_code === USDC.code && "asset_issuer" in b && b.asset_issuer === USDC.issuer,
    );
    const xlm = a.balances.find((b) => b.asset_type === "native");
    return { exists: true, usdc: usdc?.balance ?? null, xlm: xlm?.balance ?? null };
  } catch {
    return { exists: false, usdc: null, xlm: null };
  }
}

/* ---------- family (demo) ---------- */

const FAMILY_KEY = "releaseday.family.v1";

export function loadFamilyKey(): Keypair | null {
  const s = typeof window !== "undefined" ? window.localStorage.getItem(FAMILY_KEY) : null;
  try {
    return s ? Keypair.fromSecret(s) : null;
  } catch {
    return null;
  }
}

export function forgetFamilyKey() {
  window.localStorage.removeItem(FAMILY_KEY);
}

/** Opens a demo family account funded by the operator with testnet USDC. */
export async function openDemoFamily(): Promise<{ keypair: Keypair; hash: string }> {
  const keypair = Keypair.random();
  const { xdr, operator } = await post<{ xdr: string; operator: string }>("/api/family/onboard", {
    publicKey: keypair.publicKey(),
  });
  const tx = assertSafeToCosign(xdr, { signer: keypair.publicKey(), operator, allowedForSigner: FAMILY_ONBOARD_SIGNER_OPS });
  tx.sign(keypair);
  const { hash } = await submit(tx.toXDR());
  window.localStorage.setItem(FAMILY_KEY, keypair.secret());
  return { keypair, hash };
}

/** Locks `amount` USDC for `recipient` until `releaseAt` as a claimable balance. */
export async function sendGift(p: {
  family: Keypair;
  recipient: string;
  amount: string;
  releaseAt: number;
}): Promise<{ hash: string; balanceId: string }> {
  const account = await horizon().loadAccount(p.family.publicKey());
  const tx = buildGiftTx({ family: account, recipient: p.recipient, amount: p.amount, releaseAt: p.releaseAt });
  tx.sign(p.family);
  const balanceId = tx.getClaimableBalanceId(0);
  const { hash } = await submit(tx.toXDR());
  return { hash, balanceId };
}

/* ---------- release day ---------- */

export type GiftsResponse = {
  account: string;
  now: number;
  gifts: { id: string; amount: string; unlockAt: number | null; claimableNow: boolean; sponsor: string | null }[];
  readyTotal: string;
  lockedTotal: string;
  readyIds: string[];
  nextUnlock: number | null;
};

export async function fetchGifts(account: string): Promise<GiftsResponse> {
  const res = await fetch(`/api/gifts?account=${account}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't check for money right now.");
  return res.json();
}

/** Opens the wallet (if new) and claims every unlocked gift in one transaction. */
export async function claimAll(wallet: Keypair): Promise<{ hash: string; claimed: string }> {
  const { xdr, operator, claiming } = await post<{ xdr: string; operator: string; claiming: string }>(
    "/api/claim/prepare",
    { publicKey: wallet.publicKey() },
  );
  const tx = assertSafeToCosign(xdr, { signer: wallet.publicKey(), operator, allowedForSigner: CLAIM_SIGNER_OPS });
  tx.sign(wallet);
  const { hash } = await submit(tx.toXDR());
  return { hash, claimed: claiming };
}

export type PayStep = "price" | "signing" | "signed" | "settled";

export type PassResult = {
  merchant: string;
  item: string;
  price: string;
  pass: string | null;
  tx: string | null;
  explorer: string | null;
  issuedAt: string;
};

/**
 * Pays a merchant over MPP. The merchant answers 402 with the price; the
 * wallet signs only the Soroban authorization for a USDC transfer; the
 * merchant's fee payer submits it. The wallet never needs XLM.
 */
export async function payMerchant(
  wallet: Keypair,
  merchantId: string,
  onStep: (s: PayStep, detail?: string) => void,
): Promise<PassResult> {
  const mppx = Mppx.create({
    polyfill: false,
    methods: [
      stellar.charge({
        keypair: wallet,
        rpcUrl: NETWORK.rpcUrl,
        onProgress: (e) => {
          if (e.type === "challenge") onStep("price", `${e.amount} to ${e.recipient.slice(0, 6)}…`);
          if (e.type === "signing") onStep("signing");
          if (e.type === "signed") onStep("signed");
        },
      }),
    ],
  });
  const res = await mppx.fetch(`/api/merchants/${merchantId}`, { method: "POST" });
  const body = (await res.json().catch(() => ({}))) as PassResult & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Payment failed (${res.status}).`);
  const header = res.headers.get("Payment-Receipt");
  const tx = body.tx ?? (header ? Receipt.deserialize(header).reference : null);
  onStep("settled", tx ?? undefined);
  return { ...body, tx };
}

export function keypairFromSecret(secret: string): Keypair {
  return Keypair.fromSecret(secret);
}

export { TransactionBuilder };
