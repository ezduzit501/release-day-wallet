import { Asset, Networks } from "@stellar/stellar-sdk";

/**
 * Release Day runs on Stellar testnet only. Every constant that would change
 * for mainnet lives here so the switch is one file.
 */
export const NETWORK = {
  id: "stellar:testnet" as const,
  passphrase: Networks.TESTNET,
  horizonUrl: "https://horizon-testnet.stellar.org",
  rpcUrl: "https://soroban-testnet.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
  label: "Stellar testnet",
};

/** Circle's testnet USDC (classic asset) and its Stellar Asset Contract. */
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC = new Asset("USDC", USDC_ISSUER);
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

/** How long family can wait before they may take an unclaimed gift back. */
export const RECLAIM_AFTER_SECONDS = 90 * 24 * 60 * 60;

/** Demo limits, so one visitor can't drain the shared testnet treasury. */
export const DEMO_FAMILY_USDC = "30";
export const DEMO_FAMILY_XLM = "6";
export const MAX_GIFT_USDC = 30;

export function explorerTx(hash: string): string {
  return `${NETWORK.explorer}/tx/${hash}`;
}

export function explorerAccount(id: string): string {
  return `${NETWORK.explorer}/account/${id}`;
}
