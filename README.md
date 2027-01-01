# Release Day

**Gate money that unlocks the day they walk out. No bank, no seed phrase, no fees.**

Family sends money before release. It stays locked on Stellar until the release date. On release day the person scans a printed code, types a PIN, and the money is theirs. Then they pay for a bus pass, a phone plan or a meal through MPP checkout, without ever holding XLM.

- **Live demo:** https://release-day-wallet.vercel.app (Stellar testnet, test money only)
- **Demo video (59 s, captions, no audio):** https://www.youtube.com/watch?v=mDIciipOyPc, also in the repo as [`demo/release-day-demo.mp4`](demo/release-day-demo.mp4), built from screenshots of a real run on the live site by [`scripts/video/make_video.py`](scripts/video/make_video.py)
- **On-chain proof:** https://release-day-wallet.vercel.app/status and [the list below](#on-chain-proof-stellar-testnet)
- **Built for:** Stellar Hacks: Full Orbit

> Testnet prototype. The merchants are fictional demos. Nothing here moves real money. See [What's mocked or unfinished](#whats-mocked-or-unfinished).

---

## The problem

People leaving prison walk out with whatever the state gives them, often called gate money, plus whatever family can get to them. For years, in some states that money came on a prepaid release card that charged people to reach their own money.

In October 2021 the CFPB ordered JPay, a prison financial services company, to pay $4 million in consumer redress and a $2 million penalty over fees on its release cards. The CFPB says about 1.2 million of those cards were issued since 2011, that people in some states were required to take their gate money on them, and that some fees were charged before the cards were even loaded. Sources: [CFPB press release](https://www.consumerfinance.gov/about-us/newsroom/cfpb-penalizes-jpay-for-siphoning-taxpayer-funded-benefits-intended-to-help-people-re-enter-society-after-incarceration), [consent order](https://files.consumerfinance.gov/f/documents/cfpb_jpay-llc_consent-order_2021-10.pdf).

The first 72 hours out are when money matters most: a ride to the parole office, a phone that works, food. Many people walk out without a bank account, without an ID a bank will accept, and without a phone set up the way crypto wallets expect.

## Who it's for

- **Families** who want money waiting on day one, not lost to card fees or a check that takes a week to clear.
- **The person coming home**, who needs to spend dollars from any phone browser with nothing to install and nothing to memorize but a PIN.
- **Reentry programs and case managers**, who hand out release kits and want proof of what arrived and where it was spent.
- **Merchants that serve people coming home** (transit, prepaid phone, food, thrift, ID offices), who can accept payment with about fifteen lines of MPP server code.

## What it does

1. **Family locks the money.** On `/family`, a family member picks the person's first name, the release date and time, the amount and a 6-digit PIN. Their browser creates a brand-new Stellar key for the person, seals it with the PIN, and locks the USDC in a **claimable balance** with two claim rules: the person may claim at or after the release time; family may take it back if it's still unclaimed 90 days later.
2. **They get a release kit.** A printable page with a QR code. The link holds the sealed key in its `#fragment`, which browsers never send to a server. Family tells the PIN in person or on a call.
3. **Release day.** The person scans the code, sees "Mom left you $25" and a countdown. After the release time they type the PIN and tap **Claim**. One transaction opens their wallet with **0 XLM** (reserves sponsored by the operator), adds the USDC trustline and claims every gift. They pay nothing.
4. **They spend it.** Three demo merchants are live **MPP charge** endpoints. Tap **Pay $6.00** and the merchant answers HTTP 402 with a price, the phone signs only a Soroban authorization for a USDC transfer, the merchant's fee payer submits it, and the phone gets a pass with a code and the settlement hash.

## How it works

| Stellar feature | Where | Why it fits |
| --- | --- | --- |
| **MPP (Machine Payments Protocol), stellar `charge`, sponsored pull mode** | `src/app/api/merchants/[id]/route.ts`, `src/lib/client/wallet.ts` | Merchant checkout over plain HTTP 402. The buyer signs auth entries only; the server is the fee payer, so the wallet never needs XLM. Any MPP client, including an AI agent, can pay the same endpoint. |
| **Claimable balances with time predicates** | `src/lib/tx.ts` `buildGiftTx` | The release-date lock is enforced by the ledger, not our database. Family reclaim after 90 days is a second claimant with a later predicate. |
| **Sponsored reserves (CAP-33)** | `src/lib/tx.ts` `buildClaimTx` | The wallet is created with a starting balance of 0. The operator sponsors the account and trustline reserves. |
| **Operator-paid fees** | every transaction | The operator is the source of every release-day transaction and the MPP fee payer, so the person pays $0 for everything. |
| **USDC on Stellar (SAC)** | `src/lib/config.ts` | Dollars in, dollars out. MPP moves the classic USDC asset through its Stellar Asset Contract. |

### The release-day transaction

```
source: operator (pays the fee)
  beginSponsoringFutureReserves  { sponsoredId: wallet }
  createAccount                  { destination: wallet, startingBalance: 0 }
  changeTrust                    { asset: USDC, source: wallet }
  endSponsoringFutureReserves    { source: wallet }
  claimClaimableBalance          { balanceId, source: wallet }   (one per unlocked gift)
```

The server builds and signs it as the operator. **The phone checks it before co-signing** (`assertSafeToCosign` in `src/lib/tx.ts`): the operator must be the fee payer, and any operation that acts on the wallet must be one of `changeTrust` (USDC only, no removal), `endSponsoringFutureReserves` or `claimClaimableBalance`. A server that tried to slip in a payment out, a signer change or another trustline would be refused. Tests cover each case.

### The release kit

`src/lib/kit.ts`. The wallet secret is sealed with PBKDF2-SHA256 (600,000 iterations, random 16-byte salt) and AES-256-GCM (random 12-byte IV) using Web Crypto, then base64url-encoded into the link fragment with the first name, sender name, release time, optional note and public key. Wrong PINs and tampering both fail the GCM tag check.

Honest limit: a 6-digit PIN can be brute-forced offline by someone who has the link. The kit says to treat the printout like cash. The production path is a passkey smart account (Smart Account Kit) created at release, which this design is ready for because the claimant can be any address.

### MPP checkout, server side

```ts
const mppx = Mppx.create({
  secretKey: process.env.MPP_SECRET_KEY,
  methods: [stellar.charge({
    recipient: MERCHANT_ACCOUNT,
    currency: USDC_SAC,
    network: "stellar:testnet",
    feePayer: { envelopeSigner: operator }, // buyer needs no XLM
    store: Store.memory(),
  })],
});

export async function POST(req: Request) {
  const r = await mppx.charge({ amount: "6.00", description: "Northline Transit: 7-day bus pass" })(req);
  if (r.status === 402) return r.challenge;
  return r.withReceipt(Response.json({ pass: "TR-ABCD-1234" }));
}
```

### API

| Route | What it does |
| --- | --- |
| `GET /api/status` | Operator and merchant accounts, balances, USDC contract. Public. |
| `GET /api/gifts?account=G...` | Gifts waiting for a wallet, which are claimable now, next unlock time. Read-only. |
| `POST /api/family/onboard` | Demo only: opens a testnet family account with 6 XLM and 30 test USDC. Returns operator-signed XDR for the family key to co-sign. |
| `POST /api/claim/prepare` | Builds the release-day transaction for every unlocked gift. Returns operator-signed XDR. |
| `POST /api/submit` | Relays a signed transaction to Horizon. Only operator-paid transactions or USDC gifts are accepted. |
| `GET/POST /api/merchants/{transit,phone,meal}` | MPP charge endpoints. 402 first, then 200 with a pass and a `Payment-Receipt` header. |
| `POST /api/admin/setup` | Token-protected, re-runnable testnet setup: Friendbot, USDC trustline, XLM to USDC on the DEX, open merchant accounts. |

Secret keys never reach the server. The server only sees public keys and transactions to co-sign or relay.

## How to run

### Fastest: the live demo

Open https://release-day-wallet.vercel.app/family. No setup, no wallet, no environment variables.

1. **Open a test family wallet.** You get 6 XLM and 30 testnet USDC from the operator.
2. Fill in a first name, your name, keep **In 3 minutes (demo)**, pick a PIN like `482915`, and tap **Lock**.
3. Tap **Open as {name}** on the kit page. You'll see the countdown.
4. When it hits zero, type the PIN, tap **Open my wallet**, then **Claim**.
5. Pay a demo merchant. Every step links to stellar.expert.

### Locally

Requirements: Node.js 22.12 or later, npm, internet access to `horizon-testnet.stellar.org`, `soroban-testnet.stellar.org` and `friendbot.stellar.org`.

```bash
git clone https://github.com/ezduzit501/release-day-wallet
cd release-day-wallet
npm install
npm test                 # 37 unit tests, no network needed
npm run setup:testnet    # writes .env.local with a fresh testnet operator key
npm run dev              # http://localhost:3000
```

Then, once, fund and set up the operator (the setup script prints the exact command with your token):

```bash
curl -X POST http://localhost:3000/api/admin/setup -H "x-setup-token: $SETUP_TOKEN"
```

It's safe to run again; finished steps are skipped. Then open http://localhost:3000/family.

### Environment variables

All are secrets; none are committed. See `.env.example`.

| Name | What it is |
| --- | --- |
| `OPERATOR_SECRET` | Testnet secret key of the operator account. Pays fees, sponsors reserves, holds demo USDC. Demo merchant keys are derived from it. |
| `MPP_SECRET_KEY` | 32+ random characters. Binds MPP challenges to this server. |
| `SETUP_TOKEN` | 16+ random characters. Required to call `/api/admin/setup`. |

Other commands: `npm run typecheck`, `npm run build`, `npm start`.

## On-chain proof (Stellar testnet)

<!-- PROOF:START -->
End-to-end run on December 30, 2026 through the live site. Every hash opens on stellar.expert.

| Step | Transaction |
| --- | --- |
| Setup: Friendbot funds the operator | [`2c8d62b2d0…97e4b8`](https://stellar.expert/explorer/testnet/tx/2c8d62b2d053cd73528f6f48fdb03b4f35f4a2f93bf137f21c3e4788b397e4b8) |
| Setup: operator adds a USDC trustline | [`100f1b6fee…0ff76d`](https://stellar.expert/explorer/testnet/tx/100f1b6fee01f8ce48dfced6d78a7ac60899674987a0ba584349e5b35b0ff76d) |
| Setup: operator swaps 2,000 XLM for test USDC on the Stellar DEX | [`664bed433d…7c4ad1`](https://stellar.expert/explorer/testnet/tx/664bed433d274a85c740fe0eba61f9042320722fa9d731d2f87d9c87647c4ad1) |
| Setup: three demo merchant accounts opened with sponsored reserves | [`13914e11f2…296417`](https://stellar.expert/explorer/testnet/tx/13914e11f26d0aff09d9c572c263852edfba7ea871e85be37f193d5c00296417) |
| Demo family account opened with 30 test USDC | [`86f83b8586…3528d9`](https://stellar.expert/explorer/testnet/tx/86f83b8586d4c1059fc296f74aa7f0285554efc5728536c728694d588c3528d9) |
| Family locks $25 USDC until release time (claimable balance) | [`f706d1c9eb…225d26`](https://stellar.expert/explorer/testnet/tx/f706d1c9eb671b3a2cbde8064fdaf28223e96286d0fbb29cad1775890f225d26) |
| Release day: wallet opened with 0 XLM, sponsored, gift claimed | [`64ea56275b…ac17c9`](https://stellar.expert/explorer/testnet/tx/64ea56275bd9987b87b92bbeff2f173f28d7f313b40f493e0cce7ee672ac17c9) |
| MPP checkout: $6.00 bus pass, fee paid by operator | [`8654949c8b…fa0945`](https://stellar.expert/explorer/testnet/tx/8654949c8bc8dd388c52743bd0eed4bb8b49640d56bf64e6bff7444e1ffa0945) |
| MPP checkout: $8.00 meal, fee paid by operator | [`917dc25810…eddb46`](https://stellar.expert/explorer/testnet/tx/917dc25810800129e8557c0ce6aa0594e10e63ace4acc3968651ebb8b2eddb46) |

Second run, recorded for the demo video (wallet [`GCXU6P…WZJX6`](https://stellar.expert/explorer/testnet/account/GCXU6PPJ6PYIZWPRT4FIOYVJ6GUYOQP46WV2M63HCGQOMPA5LK3WZJX6) ends with 10 USDC and 0 XLM):

| Step | Transaction |
| --- | --- |
| Demo family account opened with 30 test USDC | [`ccd763d5fd…77ebcc`](https://stellar.expert/explorer/testnet/tx/ccd763d5fd8c5f67ee7c3055ab2e3f7ad11e585cca40c1af34145c164077ebcc) |
| Family locks $25 USDC until release time | [`82ab6aa4e9…bb687b`](https://stellar.expert/explorer/testnet/tx/82ab6aa4e9eff99c27cb46d854971b17311caf3aa396c13413b293a930bb687b) |
| Release day: wallet opened, gift claimed | [`988492a97c…ac87c2`](https://stellar.expert/explorer/testnet/tx/988492a97ce7c502c44f676e71b05aecbbd9c24d2107399370007ada65ac87c2) |
| MPP checkout: $15.00 phone plan, fee paid by operator | [`54f4090e14…fed4cad3`](https://stellar.expert/explorer/testnet/tx/54f4090e1452f95f49f238100ae4db11bc72a59399f48cb75a7a6773fed4cad3) |

Accounts:

- Operator (fee payer and reserve sponsor): [`GCH76PYTO66AJ7KWLCXVVJAU4TVKBVELRRJ4TQU7FGFM72R7XRNDIUJL`](https://stellar.expert/explorer/testnet/account/GCH76PYTO66AJ7KWLCXVVJAU4TVKBVELRRJ4TQU7FGFM72R7XRNDIUJL)
- Merchants: transit [`GCMAZGGCFL3ARA4RTEFBMGIPYIJ374N2L6KN2C3KBZAY3J3OXI5QHGNW`](https://stellar.expert/explorer/testnet/account/GCMAZGGCFL3ARA4RTEFBMGIPYIJ374N2L6KN2C3KBZAY3J3OXI5QHGNW), phone [`GBZQROGMWF5RNFIPZPJRF4BWXNUFAN3GUPS44SMJDRQLKUCJTRZPTXOA`](https://stellar.expert/explorer/testnet/account/GBZQROGMWF5RNFIPZPJRF4BWXNUFAN3GUPS44SMJDRQLKUCJTRZPTXOA), meal [`GDF2FFPTTMPDABLG5XYZ4VYHQCKGAVJW2SG3YXRTGN43YHC76UFJHPDO`](https://stellar.expert/explorer/testnet/account/GDF2FFPTTMPDABLG5XYZ4VYHQCKGAVJW2SG3YXRTGN43YHC76UFJHPDO)
- Test-run wallet: [`GBOJ5WV7JGM7UOPG6RABJLK7RCL4AAIQYBWJWDHLSWNQEQLLG4LTTQNL`](https://stellar.expert/explorer/testnet/account/GBOJ5WV7JGM7UOPG6RABJLK7RCL4AAIQYBWJWDHLSWNQEQLLG4LTTQNL). End state checked on Horizon: 11.0000000 USDC, 0 XLM, account and trustline reserves sponsored by the operator.
- USDC Stellar Asset Contract: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`

No custom Soroban contract is deployed. The app uses Stellar's built-in claimable balances, sponsored reserves and the USDC Stellar Asset Contract through MPP. The full list with labels is in `deployments/testnet.json` and on the live `/status` page.
<!-- PROOF:END -->

## What's mocked or unfinished

- **Testnet only.** Test USDC, test XLM. No mainnet deployment.
- **Family funding is a demo wallet** funded by the operator. A real family would pay from any Stellar wallet or a card through an on-ramp partner. The on-ramp is not built.
- **The merchants are fictional.** Northline Transit, Day One Mobile and Corner Kitchen are names we made up. Their MPP endpoints and accounts are real on testnet.
- **No cash-out.** A real product needs an off-ramp (for example a cash pickup partner). Not built.
- **PIN-sealed link, not a passkey.** See the limit above.
- **Replay store is in memory** per server instance (`Store.memory()`), as the MPP docs say is fine for one process. A multi-instance production deploy needs a shared atomic store such as Redis.
- **Rate limits are per instance** and only slow down casual draining of the shared test treasury.
- **No compliance layer.** A real money product needs KYC rules, money transmission licensing or a licensed partner, and a decision on who the operator is. None of that is here.
- **No users or traction yet.** Nobody outside the builder has used it. See the roadmap.

## Roadmap

1. Passkey smart accounts for the person (Smart Account Kit) instead of the PIN link.
2. A reentry program pilot: case managers print kits at release planning, family funds them.
3. Card on-ramp for family; cash pickup off-ramp for the person.
4. A merchant kit: the MPP route above as a package, plus a printable "Pay with Release Day" sign.
5. Agent budgets: a case manager's AI assistant pays for a bus pass or an ID fee from a capped allowance, using the same MPP endpoints.

## Project layout

```
src/lib/config.ts            network, USDC, limits
src/lib/kit.ts               PIN sealing and the release-kit link
src/lib/tx.ts                gift, claim and onboarding transactions + the co-sign safety check
src/lib/gifts.ts             reading claimable balances and their time locks
src/lib/money.ts             exact 7-decimal money math
src/lib/merchants.ts         the demo merchant catalog
src/lib/client/wallet.ts     browser wallet: sign, claim, pay over MPP
src/lib/server/operator.ts   operator key, derived merchant keys, Horizon helpers
src/app/api/**               the routes above
src/app/family, src/app/r    the two screens
test/                        vitest unit tests
```

## Builder

James Hensley, founder of Reclaimed Ventures LLC, Conway, Arkansas.

## License

MIT
