"use client";
import { useEffect, useState } from "react";
import { usd } from "@/lib/money";

type Status = {
  network: string;
  usdc: { sac: string; issuer: string };
  operator: { account: string; explorer: string; funded: boolean; xlm: string | null; usdc: string | null };
  merchants: { id: string; name: string; account: string; explorer: string; ready: boolean; usdcReceived: string | null; endpoint: string }[];
  ready: boolean;
  error?: string;
};

export function StatusLive() {
  const [s, setS] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/status", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `Status ${r.status}`);
        setS(j);
      })
      .catch((e) => setErr(e.message));
  }, []);
  if (err) return <div className="error">{err}</div>;
  if (!s) return <div className="card muted">Reading live accounts from Horizon…</div>;
  return (
    <>
      <div className="card">
        <h3>
          Operator {s.ready ? <span className="chip">ready</span> : <span className="chip amber">needs setup</span>}
        </h3>
        <p className="small muted">Pays every network fee and sponsors every wallet&apos;s reserves. Holds the demo treasury.</p>
        <div className="mono small">
          <a href={s.operator.explorer}>{s.operator.account}</a>
        </div>
        <p className="small" style={{ marginTop: "0.5rem", marginBottom: 0 }}>
          XLM {s.operator.xlm ?? "0"} · USDC {s.operator.usdc ?? "0"}
        </p>
      </div>
      <div className="card">
        <h3>Demo merchants (MPP charge endpoints)</h3>
        <ul className="activity">
          {s.merchants.map((m) => (
            <li key={m.id}>
              <span>
                {m.name} <span className="muted small mono">POST {m.endpoint}</span>
                <br />
                <a className="mono small" href={m.explorer}>
                  {m.account.slice(0, 8)}…{m.account.slice(-6)}
                </a>
              </span>
              <span>{m.ready ? `${usd(m.usdcReceived)} received` : "not open"}</span>
            </li>
          ))}
        </ul>
        <p className="small muted" style={{ marginBottom: 0 }}>
          USDC token contract (SAC): <span className="mono">{s.usdc.sac}</span>
        </p>
      </div>
    </>
  );
}
