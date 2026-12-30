/**
 * The release kit.
 *
 * Family sets up the wallet before release day. The wallet's secret key is
 * generated in the family member's browser, encrypted with a PIN the person
 * will be told, and packed into the URL fragment of a link that can be
 * printed as a QR code. The fragment never reaches any server, and nobody,
 * including Release Day, can spend the money without the PIN.
 *
 * Encryption: PBKDF2-SHA256 (600,000 iterations) derives an AES-256-GCM key
 * from the PIN and a random 16-byte salt. The 12-byte IV is random per kit.
 */
import { StrKey } from "@stellar/stellar-sdk";

export const KIT_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;

export type ReleaseKit = {
  v: typeof KIT_VERSION;
  /** First name of the person coming home. */
  name: string;
  /** Who sent the money, as the person knows them ("Mom", "Uncle Ray"). */
  from: string;
  /** Unix seconds. The money can't be claimed before this moment. */
  releaseAt: number;
  /** Optional short note shown on release day. */
  note?: string;
  /** The wallet's public key (G...). */
  pub: string;
  /** base64url(salt | iv | AES-GCM ciphertext of the secret key). */
  enc: string;
};

const WEAK_PINS = new Set([
  "000000", "111111", "222222", "333333", "444444", "555555", "666666",
  "777777", "888888", "999999", "123456", "654321", "121212", "112233",
]);

export function pinProblem(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return "Use exactly 6 digits.";
  if (WEAK_PINS.has(pin)) return "That PIN is too easy to guess. Pick another.";
  return null;
}

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("Web Crypto is not available in this environment.");
  return c.subtle;
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("Not base64url.");
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(pin: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptSecret(secret: string, pin: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  if (!StrKey.isValidEd25519SecretSeed(secret)) throw new Error("Not a Stellar secret key.");
  const problem = pinProblem(pin);
  if (problem) throw new Error(problem);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt, iterations);
  const ct = new Uint8Array(
    await subtle().encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(secret)),
  );
  const packed = new Uint8Array(salt.length + iv.length + ct.length);
  packed.set(salt, 0);
  packed.set(iv, salt.length);
  packed.set(ct, salt.length + iv.length);
  return toBase64Url(packed);
}

export class WrongPinError extends Error {
  constructor() {
    super("That PIN doesn't match this kit.");
    this.name = "WrongPinError";
  }
}

export async function decryptSecret(enc: string, pin: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const packed = fromBase64Url(enc);
  if (packed.length < 16 + 12 + 16) throw new Error("This kit is damaged.");
  const salt = packed.slice(0, 16);
  const iv = packed.slice(16, 28);
  const ct = packed.slice(28);
  const key = await deriveKey(pin, salt, iterations);
  let plain: ArrayBuffer;
  try {
    plain = await subtle().decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, ct as BufferSource);
  } catch {
    throw new WrongPinError();
  }
  const secret = new TextDecoder().decode(plain);
  if (!StrKey.isValidEd25519SecretSeed(secret)) throw new Error("This kit is damaged.");
  return secret;
}

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";

export function encodeKit(kit: ReleaseKit): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(kit)));
}

/** Parses and validates a kit from a URL fragment. Throws a readable error. */
export function decodeKit(fragment: string): ReleaseKit {
  const raw = fragment.replace(/^#/, "").replace(/^k=/, "");
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(new TextDecoder().decode(fromBase64Url(raw)));
  } catch {
    throw new Error("This link isn't a Release Day kit, or part of it is missing.");
  }
  if (obj.v !== KIT_VERSION) throw new Error("This kit was made by a newer version of Release Day.");
  const pub = String(obj.pub ?? "");
  if (!StrKey.isValidEd25519PublicKey(pub)) throw new Error("This kit has no valid wallet address.");
  const releaseAt = Number(obj.releaseAt);
  if (!Number.isInteger(releaseAt) || releaseAt <= 0) throw new Error("This kit has no valid release date.");
  const enc = String(obj.enc ?? "");
  if (!enc) throw new Error("This kit has no wallet key.");
  const note = clean(obj.note, 280);
  return {
    v: KIT_VERSION,
    name: clean(obj.name, 40) || "you",
    from: clean(obj.from, 40) || "family",
    releaseAt,
    ...(note ? { note } : {}),
    pub,
    enc,
  };
}
