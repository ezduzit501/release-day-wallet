import "server-only";
import { createHash } from "node:crypto";
import { Horizon, Keypair } from "@stellar/stellar-sdk";
import { NETWORK, USDC } from "../config";
import { MERCHANTS, type Merchant } from "../merchants";

/**
 * The operator is the one account that pays network fees and sponsors
 * reserves for every wallet. It also holds the testnet USDC used to fund
 * demo family accounts. Its secret is the only chain secret the server needs;
 * demo merchant keys are derived from it so they never have to be stored.
 */
export function operatorKeypair(): Keypair {
  const secret = process.env.OPERATOR_SECRET;
  if (!secret) throw new ConfigError("OPERATOR_SECRET is not set. See README > How to run.");
  return Keypair.fromSecret(secret);
}

export function mppSecretKey(): string {
  const key = process.env.MPP_SECRET_KEY;
  if (!key || key.length < 32) throw new ConfigError("MPP_SECRET_KEY is not set (32+ random characters).");
  return key;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function merchantKeypair(id: Merchant["id"]): Keypair {
  const seed = createHash("sha256").update(`${operatorKeypair().secret()}:release-day:merchant:${id}`).digest();
  return Keypair.fromRawEd25519Seed(seed);
}

export function merchantAccounts(): Record<Merchant["id"], string> {
  return Object.fromEntries(MERCHANTS.map((m) => [m.id, merchantKeypair(m.id).publicKey()])) as Record<
    Merchant["id"],
    string
  >;
}

export const horizon = () => new Horizon.Server(NETWORK.horizonUrl);

export async function loadAccountOrNull(id: string): Promise<Horizon.AccountResponse | null> {
  try {
    return await horizon().loadAccount(id);
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

export function isNotFound(e: unknown): boolean {
  const status = (e as { response?: { status?: number } })?.response?.status;
  return status === 404 || (e as { name?: string })?.name === "NotFoundError";
}

export function usdcBalance(acct: Horizon.AccountResponse | null): string | null {
  if (!acct) return null;
  const line = acct.balances.find(
    (b) => "asset_code" in b && b.asset_code === USDC.code && "asset_issuer" in b && b.asset_issuer === USDC.issuer,
  );
  return line ? line.balance : null;
}

export function xlmBalance(acct: Horizon.AccountResponse | null): string | null {
  if (!acct) return null;
  return acct.balances.find((b) => b.asset_type === "native")?.balance ?? null;
}

/** Turns a Horizon submit error into one readable line with result codes. */
export function horizonErrorMessage(e: unknown): string {
  const extras = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } })?.response?.data?.extras;
  if (extras?.result_codes) return `Stellar rejected the transaction: ${JSON.stringify(extras.result_codes)}`;
  return e instanceof Error ? e.message : String(e);
}
