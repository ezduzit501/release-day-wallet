"use client";

import { useCallback, useEffect, useState } from "react";
import type { Keypair } from "@stellar/stellar-sdk";
import { explorerTx } from "@/lib/config";
import { usd } from "@/lib/gifts";
import { decodeKit, decryptSecret, WrongPinError, type ReleaseKit } from "@/lib/kit";
import { MERCHANTS, type Merchant } from "@/lib/merchants";
import {
  balances,
  claimAll,
  fetchGifts,
  keypairFromSecret,
  payMerchant,
  type Balances,
  type GiftsResponse,
  type PassResult,
  type PayStep,
} from "@/lib/client/wallet";
import { Steps } from "@/components/Steps";

type Receipt = PassResult & { at: string };

function receiptsKey(pub: string) {
  return `releaseday.receipts.${pub}`;
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function fmtCountdown(sec: number) {
  if (sec <= 0) return "00:00:00";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const hms = [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
  return d > 0 ? `${d}d ${hms}` : hms;
}

export default function ReleaseFlow() {
  const [kit, setKit] = useState<ReleaseKit | null>(null);
  const [kitError, setKitError] = useState<string | null>(null);
  const [gifts, setGifts] = useState<GiftsResponse | null>(null);
  const [bal, setBal] = useState<Balances | null>(null);
  const [wallet, setWallet] = useState<Keypair | null>(null);
  const [pin, setPin] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimStep, setClaimStep] = useState<string | null>(null);
  const [claimHash, setClaimHash] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    try {
      setKit(decodeKit(window.location.hash));
    } catch (e) {
      setKitError((e as Error).message);
    }
  }, []);

  const refresh = useCallback(async (pub: string) => {
    const [g, b] = await Promise.all([fetchGifts(pub).catch(() => null), balances(pub)]);
    if (g) setGifts(g);
    setBal(b);
  }, []);

  useEffect(() => {
    if (!kit) return;
    refresh(kit.pub);
    const t = setInterval(() => refresh(kit.pub), 15_000);
    return () => clearInterval(t);
  }, [kit, refresh]);

  // Re-check the chain the moment a lock expires, instead of waiting for the next poll.
  const unlockAt = gifts?.nextUnlock ?? null;
  const expired = unlockAt !== null && now >= unlockAt;
  useEffect(() => {
    if (kit && expired) {
      const t = setTimeout(() => refresh(kit.pub), 1500);
      return () => clearTimeout(t);
    }
  }, [kit, expired, refresh]);

  if (kitError)
    return (
      <main className="narrow">
        <h1 style={{ fontSize: "1.8rem" }}>This link didn&apos;t open</h1>
        <div className="error">{kitError}</div>
        <p className="muted" style={{ marginTop: "1rem" }}>
          Scan the code on your printed kit again, or ask the person who sent it to share the link once more.
        </p>
      </main>
    );
  if (!kit) return <main className="narrow"><p className="muted">Opening your kit…</p></main>;

  const secondsLeft = kit.releaseAt - now;
  const locked = secondsLeft > 0;
  const giftTotal = gifts ? (gifts.readyTotal !== "0.0000000" ? gifts.readyTotal : gifts.lockedTotal) : null;
  const inWallet = bal?.usdc && Number(bal.usdc) > 0 ? bal.usdc : null;
  const waiting = giftTotal && giftTotal !== "0.0000000" ? usd(giftTotal) : inWallet ? usd(inWallet) : null;
  const hasReady = !!gifts && gifts.readyIds.length > 0;

  async function onUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!kit) return;
    setError(null);
    setUnlocking(true);
    try {
      const secret = await decryptSecret(kit.enc, pin);
      const kp = keypairFromSecret(secret);
      if (kp.publicKey() !== kit.pub) throw new Error("This kit is damaged.");
      setWallet(kp);
      setPin("");
    } catch (err) {
      setError(err instanceof WrongPinError ? "That PIN isn't right. Check with the person who sent it." : (err as Error).message);
    } finally {
      setUnlocking(false);
    }
  }

  async function onClaim() {
    if (!wallet || !kit) return;
    setError(null);
    setClaimStep("check");
    try {
      setClaimStep("open");
      const { hash } = await claimAll(wallet);
      setClaimStep("done");
      setClaimHash(hash);
      await refresh(kit.pub);
    } catch (err) {
      setClaimStep(null);
      setError((err as Error).message);
    }
  }

  const hasMoney = !!bal?.usdc && Number(bal.usdc) > 0;

  return (
    <main className="narrow">
      <div className="small muted" style={{ marginTop: "0.5rem" }}>
        Welcome home, {kit.name}
      </div>

      {!wallet && (
        <>
          <h1 style={{ fontSize: "2rem" }}>
            {kit.from} left you {waiting ?? "money"}.
          </h1>
          {kit.note && (
            <div className="card" style={{ fontStyle: "italic" }}>
              &ldquo;{kit.note}&rdquo; <span className="muted">— {kit.from}</span>
            </div>
          )}
          <div className="card" style={{ textAlign: "center" }}>
            {locked ? (
              <>
                <span className="chip amber">Locked on Stellar until release</span>
                <div className="countdown" style={{ marginTop: "0.6rem" }}>{fmtCountdown(secondsLeft)}</div>
                <div className="small muted">
                  Opens {new Date(kit.releaseAt * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </div>
              </>
            ) : (
              <span className="chip">Unlocked. It&apos;s yours.</span>
            )}
          </div>
          <form className="card" onSubmit={onUnlock}>
            <label htmlFor="pin" style={{ marginTop: 0 }}>
              Enter your 6-digit PIN
            </label>
            <input
              id="pin"
              className="pin-input"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            {error && <div className="error">{error}</div>}
            <button className="btn block" style={{ marginTop: "1rem" }} disabled={pin.length !== 6 || unlocking}>
              {unlocking ? "Unlocking…" : "Open my wallet"}
            </button>
            <div className="hint">Your PIN never leaves this phone.</div>
          </form>
        </>
      )}

      {wallet && (
        <>
          <div className="card">
            <div className="small muted">Your balance</div>
            <div className="balance">{usd(bal?.usdc)}</div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <span className="chip">USDC on Stellar testnet</span>
              <span className="chip gray">XLM held: {bal?.xlm ? Number(bal.xlm).toString() : "0"}</span>
              <span className="chip gray">Fees you paid: $0.00</span>
            </div>
            {gifts && gifts.lockedTotal !== "0.0000000" && gifts.nextUnlock && (
              <p className="small muted" style={{ marginTop: "0.7rem", marginBottom: 0 }}>
                {usd(gifts.lockedTotal)} more unlocks in {fmtCountdown(gifts.nextUnlock - now)}.
              </p>
            )}
          </div>

          {hasReady && (
            <div className="card">
              <h3>{usd(gifts!.readyTotal)} from {kit.from} is ready</h3>
              <p className="small muted">
                One step opens your wallet and moves the money in. Release Day covers the network fee and the account
                reserve, so you don&apos;t need any crypto.
              </p>
              {claimStep && (
                <Steps
                  items={[
                    { key: "check", label: "Checking the lock on Stellar" },
                    { key: "open", label: "Opening your wallet, fees covered" },
                    { key: "done", label: "Money moved into your wallet" },
                  ]}
                  active={claimStep}
                  done={claimStep === "done"}
                />
              )}
              {error && <div className="error">{error}</div>}
              <button className="btn block" style={{ marginTop: "1rem" }} onClick={onClaim} disabled={!!claimStep && claimStep !== "done"}>
                {claimStep && claimStep !== "done" ? "Claiming…" : `Claim ${usd(gifts!.readyTotal)}`}
              </button>
            </div>
          )}

          {!hasReady && !hasMoney && gifts && (
            <div className="card" style={{ textAlign: "center" }}>
              {gifts.nextUnlock ? (
                <>
                  <span className="chip amber">Still locked</span>
                  <div className="countdown" style={{ marginTop: "0.6rem" }}>{fmtCountdown(gifts.nextUnlock - now)}</div>
                  <div className="small muted">You can claim it the moment the timer hits zero.</div>
                </>
              ) : (
                <div className="muted">No money is waiting for this wallet right now.</div>
              )}
            </div>
          )}

          {claimHash && (
            <div className="ok">
              Claimed. <a href={explorerTx(claimHash)}>See it on Stellar</a>
            </div>
          )}

          {hasMoney && <Spend wallet={wallet} onPaid={() => refresh(kit.pub)} balance={bal?.usdc ?? "0"} />}
        </>
      )}
    </main>
  );
}

function Spend({ wallet, onPaid, balance }: { wallet: Keypair; onPaid: () => void; balance: string }) {
  const [paying, setPaying] = useState<Merchant["id"] | null>(null);
  const [step, setStep] = useState<PayStep | null>(null);
  const [last, setLast] = useState<PassResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);

  useEffect(() => {
    try {
      setReceipts(JSON.parse(localStorage.getItem(receiptsKey(wallet.publicKey())) ?? "[]"));
    } catch {
      setReceipts([]);
    }
  }, [wallet]);

  async function pay(m: Merchant) {
    setError(null);
    setLast(null);
    setPaying(m.id);
    setStep("price");
    try {
      const result = await payMerchant(wallet, m.id, (s) => setStep(s));
      setLast(result);
      const next = [{ ...result, at: new Date().toISOString() }, ...receipts].slice(0, 20);
      setReceipts(next);
      localStorage.setItem(receiptsKey(wallet.publicKey()), JSON.stringify(next));
      onPaid();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPaying(null);
      setStep(null);
    }
  }

  return (
    <>
      <div className="card">
        <h3>Spend it on day one</h3>
        <p className="small muted">Demo merchants. Each one is a live MPP checkout that settles on Stellar testnet.</p>
        {MERCHANTS.map((m) => {
          const short = Number(balance) < Number(m.price);
          return (
            <div key={m.id}>
              <div className="merchant">
                <div>
                  <div className="merchant-name">{m.item}</div>
                  <div className="small muted">
                    {m.name} <span className="chip gray">demo</span>
                  </div>
                </div>
                <button className="btn small" onClick={() => pay(m)} disabled={paying !== null || short}>
                  {paying === m.id ? "Paying…" : `Pay $${m.price}`}
                </button>
              </div>
              {paying === m.id && (
                <Steps
                  items={[
                    { key: "price", label: "Merchant sent its price (HTTP 402, MPP)" },
                    { key: "signing", label: "Signing a USDC transfer on this phone" },
                    { key: "signed", label: "Merchant settling on Stellar, fee covered" },
                    { key: "settled", label: "Paid" },
                  ]}
                  active={step}
                />
              )}
            </div>
          );
        })}
        {error && <div className="error">{error}</div>}
        {last && (
          <div className="pass">
            <div className="small muted">
              {last.merchant} · {last.item}
            </div>
            <div className="pass-code">{last.pass ?? "PAID"}</div>
            <div className="small">
              ${last.price} paid in USDC.{" "}
              {last.tx && <a href={explorerTx(last.tx)}>Settlement on Stellar</a>}
            </div>
          </div>
        )}
      </div>

      {receipts.length > 0 && (
        <div className="card">
          <h3>Receipts</h3>
          <ul className="activity">
            {receipts.map((r) => (
              <li key={`${r.tx}-${r.at}`}>
                <span>
                  {r.item} <span className="muted small">· {r.merchant}</span>
                </span>
                <span>
                  ${r.price} {r.tx && <a className="small" href={explorerTx(r.tx)}>tx</a>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
