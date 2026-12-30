"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import QRCode from "qrcode";
import { MAX_GIFT_USDC, explorerTx } from "@/lib/config";
import { usd } from "@/lib/gifts";
import { encodeKit, encryptSecret, pinProblem, type ReleaseKit } from "@/lib/kit";
import { balances, forgetFamilyKey, loadFamilyKey, openDemoFamily, sendGift, type Balances } from "@/lib/client/wallet";
import { Steps } from "@/components/Steps";

type Made = { kit: ReleaseKit; link: string; qr: string; hash: string; amount: string };

const MIN = 60;
function toLocalInput(unix: number) {
  const d = new Date(unix * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FamilyFlow() {
  const [family, setFamily] = useState<Keypair | null>(null);
  const [bal, setBal] = useState<Balances | null>(null);
  const [opening, setOpening] = useState(false);
  const [openHash, setOpenHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("25");
  const [quick, setQuick] = useState<"3m" | "tomorrow" | "custom">("3m");
  const [releaseLocal, setReleaseLocal] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState<null | "keys" | "lock" | "kit">(null);
  const [made, setMade] = useState<Made | null>(null);

  const refresh = useCallback(async (kp: Keypair) => setBal(await balances(kp.publicKey())), []);

  useEffect(() => {
    const kp = loadFamilyKey();
    if (kp) {
      setFamily(kp);
      refresh(kp);
    }
    setReleaseLocal(toLocalInput(Math.floor(Date.now() / 1000) + 3 * MIN));
  }, [refresh]);

  const releaseAt = useMemo(() => {
    if (quick === "3m") return null; // computed at submit time so it's always 3 minutes ahead
    const t = Math.floor(new Date(releaseLocal).getTime() / 1000);
    return Number.isFinite(t) ? t : NaN;
  }, [quick, releaseLocal]);

  async function onOpenFamily() {
    setError(null);
    setOpening(true);
    try {
      const { keypair, hash } = await openDemoFamily();
      setFamily(keypair);
      setOpenHash(hash);
      await refresh(keypair);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOpening(false);
    }
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    if (!family) return;
    setError(null);
    const amt = Number(amount);
    if (!name.trim()) return setError("Add their first name.");
    if (!from.trim()) return setError("Add your name the way they know you.");
    if (!Number.isFinite(amt) || amt <= 0 || amt > MAX_GIFT_USDC) return setError(`Amount must be between $1 and $${MAX_GIFT_USDC} in the demo.`);
    if (bal?.usdc && amt > Number(bal.usdc)) return setError("That's more than this family wallet holds.");
    const problem = pinProblem(pin);
    if (problem) return setError(problem);
    if (pin !== pin2) return setError("The two PINs don't match.");
    const at = quick === "3m" ? Math.floor(Date.now() / 1000) + 3 * MIN : releaseAt;
    if (!at || Number.isNaN(at)) return setError("Pick a release date and time.");

    try {
      setBusy("keys");
      const wallet = Keypair.random();
      const enc = await encryptSecret(wallet.secret(), pin);
      const kit: ReleaseKit = {
        v: 1,
        name: name.trim().slice(0, 40),
        from: from.trim().slice(0, 40),
        releaseAt: at,
        ...(note.trim() ? { note: note.trim().slice(0, 280) } : {}),
        pub: wallet.publicKey(),
        enc,
      };
      setBusy("lock");
      const amountStr = amt.toFixed(2);
      const { hash } = await sendGift({ family, recipient: wallet.publicKey(), amount: amountStr, releaseAt: at });
      setBusy("kit");
      const link = `${window.location.origin}/r#k=${encodeKit(kit)}`;
      const qr = await QRCode.toDataURL(link, { errorCorrectionLevel: "L", margin: 1, width: 440 });
      setMade({ kit, link, qr, hash, amount: amountStr });
      setPin("");
      setPin2("");
      await refresh(family);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (made) return <KitReady made={made} onAnother={() => setMade(null)} />;

  return (
    <main className="narrow">
      <h1 style={{ fontSize: "2rem", marginTop: "0.5rem" }}>Send money for release day</h1>
      <p className="muted">
        You lock the money now. It opens on their release date, on their phone, with a PIN you tell them.
      </p>

      <div className="card">
        <h3>1. Your family wallet</h3>
        {!family ? (
          <>
            <p className="muted small">
              For the demo, Release Day opens a testnet wallet for you with $30 in test USDC. In real life you&apos;d pay
              from any Stellar wallet, or with a card through a ramp partner (not built yet).
            </p>
            <button className="btn block" onClick={onOpenFamily} disabled={opening}>
              {opening ? "Opening your test wallet…" : "Open a test family wallet"}
            </button>
          </>
        ) : (
          <>
            <div className="small muted">Balance</div>
            <div className="balance" style={{ fontSize: "2rem" }}>
              {usd(bal?.usdc)} <span className="chip">testnet USDC</span>
            </div>
            <div className="small mono muted">{family.publicKey()}</div>
            {openHash && (
              <p className="small" style={{ marginTop: "0.5rem" }}>
                Opened on chain: <a href={explorerTx(openHash)}>view transaction</a>
              </p>
            )}
            <button
              className="btn secondary small"
              style={{ marginTop: "0.6rem" }}
              onClick={() => {
                forgetFamilyKey();
                setFamily(null);
                setBal(null);
              }}
            >
              Forget this test wallet
            </button>
          </>
        )}
      </div>

      <form className="card" onSubmit={onSend} aria-disabled={!family}>
        <h3>2. Who it&apos;s for</h3>
        <div className="row2">
          <div>
            <label htmlFor="name">Their first name</label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Marcus" maxLength={40} />
          </div>
          <div>
            <label htmlFor="from">You, as they know you</label>
            <input id="from" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Mom" maxLength={40} />
          </div>
        </div>

        <label htmlFor="amount">Amount (USD)</label>
        <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <div className="hint">Demo limit ${MAX_GIFT_USDC}. Sent as USDC, a digital dollar.</div>

        <label>Release date and time</label>
        <div className="quick">
          <button type="button" className={quick === "3m" ? "on" : ""} onClick={() => setQuick("3m")}>
            In 3 minutes (demo)
          </button>
          <button
            type="button"
            className={quick === "tomorrow" ? "on" : ""}
            onClick={() => {
              const d = new Date();
              d.setDate(d.getDate() + 1);
              d.setHours(9, 0, 0, 0);
              setReleaseLocal(toLocalInput(Math.floor(d.getTime() / 1000)));
              setQuick("tomorrow");
            }}
          >
            Tomorrow 9 AM
          </button>
          <button type="button" className={quick === "custom" ? "on" : ""} onClick={() => setQuick("custom")}>
            Pick a date
          </button>
        </div>
        {quick !== "3m" && (
          <input
            type="datetime-local"
            style={{ marginTop: "0.5rem" }}
            value={releaseLocal}
            onChange={(e) => {
              setReleaseLocal(e.target.value);
              setQuick("custom");
            }}
          />
        )}
        <div className="hint">The money can&apos;t be claimed before this time. If it&apos;s never claimed, you can take it back 90 days later.</div>

        <label htmlFor="note">A note for release day (optional)</label>
        <textarea id="note" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Proud of you. Call me when you're out." />

        <h3 style={{ marginTop: "1.2rem" }}>3. Their PIN</h3>
        <div className="row2">
          <div>
            <label htmlFor="pin">6-digit PIN</label>
            <input id="pin" className="pin-input masked" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
          <div>
            <label htmlFor="pin2">Again</label>
            <input id="pin2" className="pin-input masked" inputMode="numeric" autoComplete="off" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
          </div>
        </div>
        <div className="hint">Tell them the PIN on a call or a visit. Never write it on the printed kit.</div>

        {busy && (
          <Steps
            items={[
              { key: "keys", label: "Creating their wallet key and sealing it with the PIN" },
              { key: "lock", label: "Locking the money on Stellar until release time" },
              { key: "kit", label: "Making the printable kit" },
            ]}
            active={busy}
          />
        )}
        {error && <div className="error">{error}</div>}
        <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={!family || busy !== null}>
          {busy ? "Working…" : `Lock ${amount ? usd(Number(amount || 0).toFixed(2)) : ""} for release day`}
        </button>
        {!family && <div className="hint">Open your family wallet first.</div>}
      </form>
    </main>
  );
}

function KitReady({ made, onAnother }: { made: Made; onAnother: () => void }) {
  const [copied, setCopied] = useState(false);
  const when = new Date(made.kit.releaseAt * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  return (
    <main className="narrow">
      <div className="no-print">
        <span className="eyebrow">Locked on Stellar</span>
        <h1 style={{ fontSize: "2rem" }}>{usd(made.amount)} is waiting for {made.kit.name}.</h1>
        <p className="muted">
          It unlocks {when}. Print this kit or text the link to someone who&apos;ll be there on release day. Tell{" "}
          {made.kit.name} the PIN yourself.
        </p>
        <p className="small">
          Lock transaction: <a href={explorerTx(made.hash)}>view on stellar.expert</a>
        </p>
      </div>

      <div className="kit-print">
        <div style={{ fontWeight: 800, fontSize: "1.3rem" }}>Release Day</div>
        <div className="muted small">For {made.kit.name}, from {made.kit.from}</div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={made.qr} alt="QR code that opens the release day wallet" />
        <div style={{ fontWeight: 650 }}>Scan on release day. You&apos;ll need your PIN.</div>
        <div className="small muted">Opens {when}</div>
        <div className="kit-link" style={{ marginTop: "0.8rem" }}>
          {made.link}
        </div>
      </div>

      <div className="btn-row no-print">
        <button className="btn" onClick={() => window.print()}>
          Print kit
        </button>
        <button
          className="btn secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(made.link);
            setCopied(true);
          }}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
        <a className="btn secondary" href={made.link} target="_blank" rel="noreferrer">
          Open as {made.kit.name}
        </a>
      </div>
      <p className="small muted no-print" style={{ marginTop: "1rem" }}>
        Anyone with this link and the PIN can spend the money, so treat the printout like cash. The link holds the
        wallet key, sealed with the PIN, and it never touches our servers.
      </p>
      <button className="btn secondary small no-print" style={{ marginTop: "0.5rem" }} onClick={onAnother}>
        Send to someone else
      </button>
    </main>
  );
}
