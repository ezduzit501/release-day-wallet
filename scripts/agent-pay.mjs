#!/usr/bin/env node
/**
 * Pay a Release Day merchant from the command line, the way an AI agent or a
 * case manager's software would. Plain MPP: the merchant answers 402, this
 * script signs the Soroban authorization for the USDC transfer, the merchant's
 * fee payer settles it. The paying wallet needs testnet USDC, but no XLM.
 *
 *   WALLET_SECRET=S... node scripts/agent-pay.mjs [merchant] [baseUrl]
 *   merchant: transit | phone | meal          (default: transit)
 *   baseUrl:  https://release-day-wallet.vercel.app (default)
 *
 * Testnet only. Never put a mainnet secret here.
 */
import { Keypair } from "@stellar/stellar-sdk";
import { Mppx, stellar } from "@stellar/mpp/charge/client";
import { Receipt } from "mppx";

const secret = process.env.WALLET_SECRET;
if (!secret) {
  console.error("Set WALLET_SECRET to a testnet secret key (S...) that holds testnet USDC.");
  process.exit(1);
}
const merchant = process.argv[2] ?? "transit";
const base = (process.argv[3] ?? "https://release-day-wallet.vercel.app").replace(/\/$/, "");

const mppx = Mppx.create({
  polyfill: false,
  methods: [
    stellar.charge({
      keypair: Keypair.fromSecret(secret),
      rpcUrl: "https://soroban-testnet.stellar.org",
      onProgress: (e) => console.log(`[mpp] ${e.type}${"amount" in e ? ` ${e.amount}` : ""}`),
    }),
  ],
});

const res = await mppx.fetch(`${base}/api/merchants/${merchant}`, { method: "POST" });
const body = await res.json();
if (!res.ok) {
  console.error(`Payment failed (${res.status}):`, body);
  process.exit(1);
}
const header = res.headers.get("Payment-Receipt");
console.log(JSON.stringify({ ...body, receipt: header ? Receipt.deserialize(header) : null }, null, 2));
