import { describe, expect, it } from "vitest";
import { Account, Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK, RECLAIM_AFTER_SECONDS, USDC } from "@/lib/config";
import {
  assertSafeToCosign,
  buildClaimTx,
  buildFamilyOnboardTx,
  buildGiftTx,
  CLAIM_SIGNER_OPS,
  FAMILY_ONBOARD_SIGNER_OPS,
  isBalanceId,
} from "@/lib/tx";

const operatorKp = Keypair.random();
const wallet = Keypair.random();
const family = Keypair.random();
const op = () => new Account(operatorKp.publicKey(), "100");
const BAL = "00000000" + "ab".repeat(32);

describe("gift", () => {
  it("locks USDC for the person until release, and for family 90 days after", () => {
    const releaseAt = 1_800_000_000;
    const tx = buildGiftTx({ family: new Account(family.publicKey(), "5"), recipient: wallet.publicKey(), amount: "25.00", releaseAt });
    expect(tx.operations).toHaveLength(1);
    const cb = tx.operations[0] as Operation.CreateClaimableBalance;
    expect(cb.type).toBe("createClaimableBalance");
    expect(cb.amount).toBe("25.0000000");
    expect((cb.asset as Asset).code).toBe("USDC");
    const [person, fam] = cb.claimants;
    expect(person.destination).toBe(wallet.publicKey());
    expect(fam.destination).toBe(family.publicKey());
    // not(before t) == claimable at or after t
    const pt = person.predicate.notPredicate()!.absBefore().toBigInt();
    const ft = fam.predicate.notPredicate()!.absBefore().toBigInt();
    expect(pt).toBe(BigInt(releaseAt));
    expect(ft).toBe(BigInt(releaseAt + RECLAIM_AFTER_SECONDS));
    expect(isBalanceId(tx.getClaimableBalanceId(0))).toBe(true);
  });
});

describe("claim", () => {
  it("opens a brand-new wallet with 0 XLM, sponsored, then claims", () => {
    const tx = buildClaimTx({ operator: op(), recipient: wallet.publicKey(), balanceIds: [BAL], recipientExists: false, hasTrustline: false });
    expect(tx.source).toBe(operatorKp.publicKey());
    expect(tx.operations.map((o) => o.type)).toEqual([
      "beginSponsoringFutureReserves",
      "createAccount",
      "changeTrust",
      "endSponsoringFutureReserves",
      "claimClaimableBalance",
    ]);
    expect((tx.operations[1] as Operation.CreateAccount).startingBalance).toBe("0.0000000");
  });
  it("only claims when the wallet already exists with USDC", () => {
    const tx = buildClaimTx({ operator: op(), recipient: wallet.publicKey(), balanceIds: [BAL, BAL], recipientExists: true, hasTrustline: true });
    expect(tx.operations.map((o) => o.type)).toEqual(["claimClaimableBalance", "claimClaimableBalance"]);
  });
  it("refuses an empty claim", () => {
    expect(() => buildClaimTx({ operator: op(), recipient: wallet.publicKey(), balanceIds: [], recipientExists: true, hasTrustline: true })).toThrow();
  });
});

describe("co-sign safety check", () => {
  const rules = { signer: wallet.publicKey(), operator: operatorKp.publicKey(), allowedForSigner: CLAIM_SIGNER_OPS };

  it("accepts the claim the server builds", () => {
    const tx = buildClaimTx({ operator: op(), recipient: wallet.publicKey(), balanceIds: [BAL], recipientExists: false, hasTrustline: false });
    tx.sign(operatorKp);
    expect(() => assertSafeToCosign(tx.toXDR(), rules)).not.toThrow();
  });

  it("refuses a smuggled payment out of the wallet", () => {
    const tx = new TransactionBuilder(op(), { fee: "100", networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.claimClaimableBalance({ balanceId: BAL, source: wallet.publicKey() }))
      .addOperation(Operation.payment({ destination: operatorKp.publicKey(), asset: USDC, amount: "25", source: wallet.publicKey() }))
      .setTimeout(60)
      .build();
    expect(() => assertSafeToCosign(tx.toXDR(), rules)).toThrow(/payment/);
  });

  it("refuses a signer change", () => {
    const tx = new TransactionBuilder(op(), { fee: "100", networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.setOptions({ source: wallet.publicKey(), signer: { ed25519PublicKey: operatorKp.publicKey(), weight: 1 } }))
      .setTimeout(60)
      .build();
    expect(() => assertSafeToCosign(tx.toXDR(), rules)).toThrow(/setOptions/);
  });

  it("refuses a trustline to another asset, or removing USDC", () => {
    const other = new Asset("FAKE", operatorKp.publicKey());
    const t1 = new TransactionBuilder(op(), { fee: "100", networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.changeTrust({ asset: other, source: wallet.publicKey() }))
      .setTimeout(60)
      .build();
    expect(() => assertSafeToCosign(t1.toXDR(), rules)).toThrow(/not testnet USDC/);
    const t2 = new TransactionBuilder(op(), { fee: "100", networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.changeTrust({ asset: USDC, limit: "0", source: wallet.publicKey() }))
      .setTimeout(60)
      .build();
    expect(() => assertSafeToCosign(t2.toXDR(), rules)).toThrow(/removal/);
  });

  it("refuses when the wallet would pay the fee or the fee payer is someone else", () => {
    const self = new TransactionBuilder(new Account(wallet.publicKey(), "1"), { fee: "100", networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.claimClaimableBalance({ balanceId: BAL }))
      .setTimeout(60)
      .build();
    expect(() => assertSafeToCosign(self.toXDR(), rules)).toThrow(/fee payer/);
  });

  it("binds the co-signature to testnet, so it can't be replayed on mainnet", () => {
    const tx = buildClaimTx({ operator: op(), recipient: wallet.publicKey(), balanceIds: [BAL], recipientExists: true, hasTrustline: true });
    const parsed = assertSafeToCosign(tx.toXDR(), rules);
    parsed.sign(wallet);
    const sig = parsed.signatures[0].signature();
    expect(wallet.verify(parsed.hash(), sig)).toBe(true);
    const mainnet = TransactionBuilder.fromXDR(tx.toXDR(), "Public Global Stellar Network ; September 2015");
    expect(wallet.verify(mainnet.hash(), sig)).toBe(false);
  });

  it("lets the family key sign only its own USDC trustline during demo onboarding", () => {
    const tx = buildFamilyOnboardTx({ operator: op(), family: family.publicKey(), xlm: "6", usdc: "30" });
    expect(tx.operations.map((o) => o.type)).toEqual(["createAccount", "changeTrust", "payment"]);
    expect(() =>
      assertSafeToCosign(tx.toXDR(), { signer: family.publicKey(), operator: operatorKp.publicKey(), allowedForSigner: FAMILY_ONBOARD_SIGNER_OPS }),
    ).not.toThrow();
  });
});
