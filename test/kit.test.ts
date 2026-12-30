import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { decodeKit, decryptSecret, encodeKit, encryptSecret, fromBase64Url, pinProblem, toBase64Url, WrongPinError } from "@/lib/kit";

const FAST = 1_000; // fewer PBKDF2 rounds to keep tests quick; production uses 600,000

describe("PIN rules", () => {
  it("accepts six digits", () => expect(pinProblem("482915")).toBeNull());
  it("rejects wrong length and letters", () => {
    expect(pinProblem("12345")).toMatch(/6 digits/);
    expect(pinProblem("12345a")).toMatch(/6 digits/);
  });
  it("rejects obvious PINs", () => expect(pinProblem("123456")).toMatch(/too easy/));
});

describe("secret sealing", () => {
  it("round-trips with the right PIN", async () => {
    const kp = Keypair.random();
    const enc = await encryptSecret(kp.secret(), "482915", FAST);
    expect(await decryptSecret(enc, "482915", FAST)).toBe(kp.secret());
  });
  it("fails with the wrong PIN", async () => {
    const enc = await encryptSecret(Keypair.random().secret(), "482915", FAST);
    await expect(decryptSecret(enc, "482916", FAST)).rejects.toBeInstanceOf(WrongPinError);
  });
  it("uses a fresh salt and IV every time", async () => {
    const s = Keypair.random().secret();
    expect(await encryptSecret(s, "482915", FAST)).not.toBe(await encryptSecret(s, "482915", FAST));
  });
  it("refuses to seal something that isn't a Stellar secret", async () => {
    await expect(encryptSecret("hello", "482915", FAST)).rejects.toThrow(/secret key/);
  });
  it("detects tampering", async () => {
    const enc = await encryptSecret(Keypair.random().secret(), "482915", FAST);
    const bytes = fromBase64Url(enc);
    bytes[bytes.length - 1] ^= 1;
    await expect(decryptSecret(toBase64Url(bytes), "482915", FAST)).rejects.toBeInstanceOf(WrongPinError);
  });
});

describe("kit encoding", () => {
  const kp = Keypair.random();
  const kit = { v: 1 as const, name: "Marcus", from: "Mom", releaseAt: 1_800_000_000, note: "Call me", pub: kp.publicKey(), enc: "abc" };

  it("round-trips through a URL fragment", () => {
    expect(decodeKit(`#k=${encodeKit(kit)}`)).toEqual(kit);
  });
  it("produces URL-safe text", () => expect(encodeKit(kit)).toMatch(/^[A-Za-z0-9_-]+$/));
  it("strips control characters and trims long names", () => {
    const k = decodeKit(encodeKit({ ...kit, name: "Ma\u0007rcus" + "x".repeat(100) }));
    expect(k.name.startsWith("Marcus")).toBe(true);
    expect(k.name.length).toBe(40);
  });
  it("rejects garbage, bad keys and bad dates", () => {
    expect(() => decodeKit("#k=notakit")).toThrow(/isn't a Release Day kit/);
    expect(() => decodeKit(encodeKit({ ...kit, pub: "GBAD" }))).toThrow(/wallet address/);
    expect(() => decodeKit(encodeKit({ ...kit, releaseAt: -5 }))).toThrow(/release date/);
  });
});
