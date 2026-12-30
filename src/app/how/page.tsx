import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "How it works · Release Day" };

const code = {
  gift: `Operation.createClaimableBalance({
  asset: USDC,
  amount: "25.00",
  claimants: [
    // the person: any time after release
    new Claimant(wallet, not(beforeAbsoluteTime(releaseAt))),
    // family: take it back if unclaimed 90 days later
    new Claimant(family, not(beforeAbsoluteTime(releaseAt + 90d))),
  ],
})`,
  claim: `// one transaction, operator is the source and pays the fee
beginSponsoringFutureReserves({ sponsoredId: wallet })
createAccount({ destination: wallet, startingBalance: "0" })
changeTrust({ asset: USDC, source: wallet })
endSponsoringFutureReserves({ source: wallet })
claimClaimableBalance({ balanceId, source: wallet })`,
  merchant: `import { Mppx, Store, stellar } from "@stellar/mpp/charge/server";

const mppx = Mppx.create({
  secretKey: process.env.MPP_SECRET_KEY,
  methods: [stellar.charge({
    recipient: MERCHANT_ACCOUNT,
    currency: USDC_SAC,
    feePayer: { envelopeSigner: operator }, // buyer needs no XLM
    store: Store.memory(),
  })],
});

export async function POST(req: Request) {
  const r = await mppx.charge({ amount: "6.00" })(req);
  if (r.status === 402) return r.challenge;
  return r.withReceipt(Response.json({ pass: "..." }));
}`,
};

export default function How() {
  return (
    <main className="narrow" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: "2rem", marginTop: "0.5rem" }}>How Release Day works</h1>
      <p className="muted">
        Four Stellar features do all the work. Nothing about the money lives in our database. Every lock, claim and
        payment is a public testnet transaction you can check.
      </p>

      <div className="card">
        <h3>1. The gift is a time-locked claimable balance</h3>
        <p className="small muted">
          Family signs one operation from their own wallet. The ledger enforces the release date. Release Day can&apos;t
          release it early and can&apos;t take it.
        </p>
        <pre className="mono small" style={{ whiteSpace: "pre-wrap" }}>{code.gift}</pre>
      </div>

      <div className="card">
        <h3>2. The wallet key travels in the printed link</h3>
        <p className="small muted">
          The family member&apos;s browser makes a new Stellar key, seals it with the 6-digit PIN (PBKDF2-SHA256, 600,000
          rounds, then AES-256-GCM) and puts it in the link&apos;s <span className="mono">#fragment</span>. Browsers
          never send the fragment to a server. On release day the PIN opens the key in the phone&apos;s memory only.
        </p>
      </div>

      <div className="card">
        <h3>3. Release day is one sponsored transaction</h3>
        <p className="small muted">
          The server builds it and signs as fee payer. The phone checks every operation before co-signing, and refuses
          anything that would move money out or touch a trustline other than USDC.
        </p>
        <pre className="mono small" style={{ whiteSpace: "pre-wrap" }}>{code.claim}</pre>
      </div>

      <div className="card">
        <h3>4. Spending is MPP checkout</h3>
        <p className="small muted">
          Each merchant is an MPP (Machine Payments Protocol) endpoint. The first request gets HTTP 402 with a price.
          The wallet signs only the Soroban authorization for a USDC transfer. The merchant&apos;s fee payer rebuilds and
          submits it, then returns the pass with a Payment-Receipt header carrying the transaction hash. A merchant
          integration is about fifteen lines:
        </p>
        <pre className="mono small" style={{ whiteSpace: "pre-wrap" }}>{code.merchant}</pre>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Because it&apos;s plain MPP, the same endpoint can be paid by an AI agent, a case manager&apos;s software or any
          other MPP client.
        </p>
      </div>

      <div className="card">
        <h3>What is not built yet</h3>
        <ul className="small muted" style={{ marginBottom: 0 }}>
          <li>Mainnet. This runs on Stellar testnet with test USDC only.</li>
          <li>Card or cash on-ramp for family, and cash-out for the person. Family uses a demo wallet funded by us.</li>
          <li>Real merchants. The three merchants are fictional demos.</li>
          <li>Passkey wallets. The PIN-sealed link is a prototype; a 6-digit PIN can be guessed offline by someone who has the link, so treat the printout like cash.</li>
          <li>Compliance work a real money product needs (KYC rules, money transmission licensing or a licensed partner).</li>
        </ul>
      </div>

      <div className="btn-row">
        <Link className="btn" href="/family">
          Try it
        </Link>
        <Link className="btn secondary" href="/status">
          See the on-chain proof
        </Link>
      </div>
    </main>
  );
}
