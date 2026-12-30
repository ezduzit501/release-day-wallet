import Link from "next/link";
import { RELEASE_CARD_FACTS, RELEASE_DAY_COSTS } from "@/lib/fees";
import { MERCHANTS } from "@/lib/merchants";

export default function Home() {
  return (
    <main className="wrap">
      <section className="hero">
        <div>
          <span className="eyebrow">Gate money, without the gate fees</span>
          <h1>The money is waiting the day they walk out.</h1>
          <p className="lede">
            Family sends money before release. It stays locked on Stellar until the release date. On release day the
            person scans a printed code, types a PIN and the money is theirs. No bank account, no seed phrase, no fees.
          </p>
          <div className="btn-row">
            <Link className="btn" href="/family">
              Try it as family
            </Link>
            <Link className="btn secondary" href="/how">
              How it works
            </Link>
          </div>
          <p className="small muted" style={{ marginTop: "1rem" }}>
            The live demo opens a test family wallet with $30 in testnet USDC, so you can run the whole flow in about two
            minutes.
          </p>
        </div>
        <div className="phone" aria-label="Release Day wallet preview">
          <div className="phone-screen">
            <div className="small muted">Welcome home, Marcus</div>
            <div className="balance">$30.00</div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <span className="chip">From Mom</span>
              <span className="chip gray">Fees paid: $0.00</span>
            </div>
            <div className="card" style={{ marginTop: "1rem", padding: "0.9rem 1rem" }}>
              {MERCHANTS.map((m) => (
                <div className="merchant" key={m.id}>
                  <div>
                    <div className="merchant-name">{m.item}</div>
                    <div className="small muted">{m.name}</div>
                  </div>
                  <span className="price">${m.price}</span>
                </div>
              ))}
            </div>
            <p className="small muted" style={{ marginTop: "0.8rem" }}>
              Paid with MPP on Stellar. The wallet holds zero XLM.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Why this exists</h2>
        <div className="card dark">
          <p style={{ fontSize: "1.1rem" }}>{RELEASE_CARD_FACTS.summary}</p>
          <ul className="muted">
            {RELEASE_CARD_FACTS.details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Sources:{" "}
            {RELEASE_CARD_FACTS.sources.map((s, i) => (
              <span key={s.url}>
                {i > 0 && " · "}
                <a href={s.url} style={{ color: "#f6c56f" }}>
                  {s.label}
                </a>
              </span>
            ))}
          </p>
        </div>
      </section>

      <section className="section">
        <h2>Three steps</h2>
        <div className="grid3">
          <div className="card">
            <div className="step-num">1</div>
            <h3>Family locks it in</h3>
            <p className="muted">
              Pick the release date and a 6-digit PIN. The money goes into a Stellar claimable balance that can't be
              touched before that date. If it's never claimed, family can take it back after 90 days.
            </p>
          </div>
          <div className="card">
            <div className="step-num">2</div>
            <h3>They walk out and scan</h3>
            <p className="muted">
              The printed kit opens the wallet in any phone browser. The PIN unlocks a key that lives only in the link, so
              there's no app to install and no seed phrase to write down.
            </p>
          </div>
          <div className="card">
            <div className="step-num">3</div>
            <h3>They pay for day one</h3>
            <p className="muted">
              Bus pass, phone plan, a hot meal. Each checkout is an MPP payment that settles in seconds. Release Day pays
              every network fee and reserve, so the person never needs crypto to spend dollars.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>What the person pays</h2>
        <div className="card">
          <table className="costs">
            <thead>
              <tr>
                <th>Action</th>
                <th>They pay</th>
                <th>Who covers it</th>
              </tr>
            </thead>
            <tbody>
              {RELEASE_DAY_COSTS.map((c) => (
                <tr key={c.label}>
                  <td>{c.label}</td>
                  <td className="zero">{c.user}</td>
                  <td className="muted">{c.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: "0.8rem", marginBottom: 0 }}>
            A Stellar network fee is a fraction of a cent. The operator also locks a small XLM reserve per wallet, which
            comes back if the account is ever closed.
          </p>
        </div>
      </section>

      <section className="section">
        <h2>Built on what Stellar shipped</h2>
        <div className="grid3">
          <div className="card">
            <h3>MPP checkout</h3>
            <p className="muted small">
              Merchants answer HTTP 402 with a price. The wallet signs a Soroban authorization for a USDC transfer and the
              merchant&apos;s fee payer settles it. Any MPP client, human or agent, can pay the same endpoint.
            </p>
          </div>
          <div className="card">
            <h3>Time-locked claimable balances</h3>
            <p className="muted small">
              Gifts carry two claim rules: the person after the release time, family after 90 more days. The lock lives in
              the ledger, not in our database.
            </p>
          </div>
          <div className="card">
            <h3>Sponsored accounts</h3>
            <p className="muted small">
              The wallet is created with 0 XLM. Its reserves are sponsored (CAP-33) and every transaction&apos;s fee is
              paid by the operator. One transaction opens the wallet, adds USDC and claims every gift.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
