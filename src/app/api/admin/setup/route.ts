import { timingSafeEqual } from "node:crypto";
import { Asset, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK, USDC } from "@/lib/config";
import { toStroops } from "@/lib/gifts";
import { MERCHANTS } from "@/lib/merchants";
import { BASE_FEE, TX_TIMEOUT_SECONDS } from "@/lib/tx";
import { fail, json } from "@/lib/server/http";
import {
  horizon,
  horizonErrorMessage,
  loadAccountOrNull,
  merchantKeypair,
  operatorKeypair,
  usdcBalance,
  xlmBalance,
} from "@/lib/server/operator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const USDC_TARGET = "600";
const SWAP_XLM = "2000";

function authorized(req: Request): boolean {
  const expected = process.env.SETUP_TOKEN ?? "";
  const given = req.headers.get("x-setup-token") ?? new URL(req.url).searchParams.get("token") ?? "";
  if (expected.length < 16 || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/**
 * One-time (and re-runnable) testnet setup for the operator:
 * fund with Friendbot, add a USDC trustline, buy testnet USDC with XLM on the
 * Stellar DEX, and open the three demo merchant accounts with sponsored
 * reserves. Every step is skipped if it's already done.
 */
export async function POST(req: Request) {
  return runSetup(req);
}

/** Same as POST, for hosts where only GET is convenient: /api/admin/setup?token=... (testnet only). */
export async function GET(req: Request) {
  return runSetup(req);
}

async function runSetup(req: Request) {
  if (!authorized(req)) return fail("Not authorized.", 401);
  const steps: { step: string; result: string; hash?: string }[] = [];
  try {
    const kp = operatorKeypair();
    const server = horizon();

    if (!(await loadAccountOrNull(kp.publicKey()))) {
      const r = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
      const body = (await r.json().catch(() => ({}))) as { hash?: string };
      steps.push({ step: "friendbot", result: r.ok ? "funded" : `friendbot ${r.status}`, hash: body.hash });
      if (!r.ok) return json({ ok: false, steps }, 502);
    } else steps.push({ step: "friendbot", result: "already funded" });

    let op = await server.loadAccount(kp.publicKey());
    if (usdcBalance(op) === null) {
      const tx = new TransactionBuilder(op, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
        .addOperation(Operation.changeTrust({ asset: USDC }))
        .setTimeout(TX_TIMEOUT_SECONDS)
        .build();
      tx.sign(kp);
      const r = await server.submitTransaction(tx);
      steps.push({ step: "usdc-trustline", result: "added", hash: r.hash });
      op = await server.loadAccount(kp.publicKey());
    } else steps.push({ step: "usdc-trustline", result: "exists" });

    const usdc = usdcBalance(op) ?? "0";
    const xlm = xlmBalance(op) ?? "0";
    if (toStroops(usdc) < toStroops(USDC_TARGET) && toStroops(xlm) > toStroops("2500")) {
      const paths = await server.strictSendPaths(Asset.native(), SWAP_XLM, [USDC]).call();
      const best = paths.records.sort((a, b) => Number(b.destination_amount) - Number(a.destination_amount))[0];
      if (!best) {
        steps.push({ step: "swap", result: "no XLM->USDC path on the testnet DEX right now" });
      } else {
        const destMin = (Number(best.destination_amount) * 0.97).toFixed(7);
        const tx = new TransactionBuilder(op, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
          .addOperation(
            Operation.pathPaymentStrictSend({
              sendAsset: Asset.native(),
              sendAmount: SWAP_XLM,
              destination: kp.publicKey(),
              destAsset: USDC,
              destMin,
              path: best.path.map((p) => (p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code!, p.asset_issuer!))),
            }),
          )
          .setTimeout(TX_TIMEOUT_SECONDS)
          .build();
        tx.sign(kp);
        const r = await server.submitTransaction(tx);
        steps.push({ step: "swap", result: `sent ${SWAP_XLM} XLM for about ${best.destination_amount} USDC`, hash: r.hash });
        op = await server.loadAccount(kp.publicKey());
      }
    } else steps.push({ step: "swap", result: `skipped (USDC ${usdc}, XLM ${xlm})` });

    const missing = [];
    for (const m of MERCHANTS) {
      const mk = merchantKeypair(m.id);
      const acct = await loadAccountOrNull(mk.publicKey());
      if (!acct || usdcBalance(acct) === null) missing.push({ m, mk, exists: acct !== null });
    }
    if (missing.length) {
      const b = new TransactionBuilder(op, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase });
      for (const { mk, exists } of missing) {
        b.addOperation(Operation.beginSponsoringFutureReserves({ sponsoredId: mk.publicKey() }));
        if (!exists) b.addOperation(Operation.createAccount({ destination: mk.publicKey(), startingBalance: "0" }));
        b.addOperation(Operation.changeTrust({ asset: USDC, source: mk.publicKey() }));
        b.addOperation(Operation.endSponsoringFutureReserves({ source: mk.publicKey() }));
      }
      const tx = b.setTimeout(TX_TIMEOUT_SECONDS).build();
      tx.sign(kp, ...missing.map((x) => x.mk));
      const r = await server.submitTransaction(tx);
      steps.push({ step: "merchants", result: `opened ${missing.map((x) => x.m.id).join(", ")}`, hash: r.hash });
    } else steps.push({ step: "merchants", result: "all open" });

    const final = await server.loadAccount(kp.publicKey());
    return json({ ok: true, operator: kp.publicKey(), xlm: xlmBalance(final), usdc: usdcBalance(final), steps });
  } catch (e) {
    steps.push({ step: "error", result: horizonErrorMessage(e) });
    return json({ ok: false, steps }, 500);
  }
}
