# AGENTS.md

Instructions for coding agents and judges running Release Day.

## Run the tests (no network needed)

```bash
npm install
npm test          # vitest, 37 tests: PIN sealing, kit links, claim/gift transactions, co-sign safety check, time locks, money math
npm run typecheck
npm run build
```

## Run the app against Stellar testnet

Needs outbound HTTPS to horizon-testnet.stellar.org, soroban-testnet.stellar.org and friendbot.stellar.org.

```bash
npm run setup:testnet     # writes .env.local (OPERATOR_SECRET, MPP_SECRET_KEY, SETUP_TOKEN), prints the setup command
npm run dev               # http://localhost:3000
curl -X POST http://localhost:3000/api/admin/setup -H "x-setup-token: <SETUP_TOKEN>"   # once; safe to repeat
```

Then open http://localhost:3000/family and follow the README's "Fastest" steps.

## Pay a merchant as an agent

Any MPP client can pay the merchant endpoints. With a testnet wallet that holds USDC (for example the one a release kit opens):

```bash
WALLET_SECRET=S... npm run agent:pay -- transit https://release-day-wallet.vercel.app
```

## Ground rules for changes

- Testnet only. Never commit a secret; `.env*` is git-ignored except `.env.example`.
- Keep `assertSafeToCosign` (src/lib/tx.ts) strict. Any new server-built transaction that a wallet co-signs needs its own allow-list and tests.
- `@stellar/mpp` 0.7.1 needs the class-style XDR of `@stellar/stellar-sdk` 15/16; 16.4.1 is the newest that also decodes Protocol 30 ledgers. Don't bump the SDK to 17 until `@stellar/mpp` supports it.
