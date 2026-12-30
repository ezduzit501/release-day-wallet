import type { Metadata } from "next";
import proof from "../../../deployments/testnet.json";
import { StatusLive } from "./StatusLive";

export const metadata: Metadata = { title: "Status and on-chain proof · Release Day" };

type ProofTx = { label: string; hash: string };

export default function StatusPage() {
  const txs = (proof.transactions ?? []) as ProofTx[];
  return (
    <main className="narrow" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: "2rem", marginTop: "0.5rem" }}>Status and on-chain proof</h1>
      <p className="muted">
        Everything Release Day does is a public Stellar testnet transaction. This page reads the live accounts and lists
        the transactions recorded from our own end-to-end test runs.
      </p>
      <StatusLive />
      <div className="card">
        <h3>Recorded test runs</h3>
        {txs.length === 0 ? (
          <p className="muted small">No runs recorded in deployments/testnet.json yet.</p>
        ) : (
          <ul className="activity">
            {txs.map((t) => (
              <li key={t.hash}>
                <span>{t.label}</span>
                <a className="mono small" href={`https://stellar.expert/explorer/testnet/tx/${t.hash}`}>
                  {t.hash.slice(0, 10)}…{t.hash.slice(-6)}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
