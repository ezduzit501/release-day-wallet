# DoraHacks BUIDL submission: Release Day

**Project name:** Release Day

**One-line pitch:** Gate money that unlocks the day they walk out: family locks USDC on Stellar until release, the person claims it with a PIN, and spends it through MPP checkout with zero fees and zero XLM.

**Links**
- Live demo: https://release-day-wallet.vercel.app
- GitHub: https://github.com/ezduzit501/release-day-wallet
- On-chain proof page: https://release-day-wallet.vercel.app/status
- Demo video: (paste the YouTube or Vimeo link here once it's uploaded; the file is demo/release-day-demo.mp4 in the repo)

## What it is

When someone leaves prison, the first 72 hours decide a lot: getting to the parole office, getting a phone that works, eating. Family often wants money waiting for them. The ways to get it there have been costly. In October 2021 the CFPB ordered JPay to pay $4 million in redress and a $2 million penalty over fees on release cards, the prepaid cards that people in some states had to take their gate money on.

Release Day is a phone wallet built for that day.

1. **Family locks the money.** They pick the release date and time, the amount and a 6-digit PIN. Their browser creates a new Stellar key for the person, seals it with the PIN, and locks the USDC in a claimable balance: the person can claim at or after release, and family can take it back if it's still unclaimed 90 days later.
2. **A printed release kit.** A QR code whose link holds the sealed key in its #fragment, which never reaches a server.
3. **Release day.** The person scans, sees "Mom left you $25" and a countdown, types the PIN and taps Claim. One transaction opens their wallet with 0 XLM, sponsors its reserves, adds USDC and claims every gift. They pay nothing.
4. **They spend it.** Each demo merchant is a live MPP charge endpoint. The merchant answers HTTP 402, the phone signs only a Soroban authorization for a USDC transfer, the merchant's fee payer settles it, and the phone gets a pass and the settlement hash.

**Who it's for:** families of people coming home; the person themselves, who may have no bank account and no app; reentry programs that hand out release kits; and merchants near release points (transit, prepaid phone, food), who can accept it with about fifteen lines of MPP server code.

## Stellar tech used

- **MPP (Machine Payments Protocol) on Stellar**, `charge` intent, sponsored pull mode (`@stellar/mpp` 0.7.1, `mppx` 0.6.31). The buyer wallet holds no XLM; the merchant's fee payer submits.
- **Claimable balances with absolute-time predicates** for the release-date lock and the family's 90-day reclaim.
- **Sponsored reserves (CAP-33):** the wallet is created with a starting balance of 0.
- **Operator-paid fees** on every release-day transaction.
- **USDC on Stellar** (classic asset plus its Stellar Asset Contract), and a **Stellar DEX path payment** to fund the demo treasury.
- `@stellar/stellar-sdk` 16.4.1 (Protocol 30 XDR), Next.js 15 on Vercel.

## Safety design

The server builds the release-day transaction and signs as fee payer. Before co-signing, the phone checks every operation: the operator must pay the fee, and anything that acts on the wallet must be a USDC trustline, the end of sponsorship, or a claim. A payment out, a signer change or another trustline is refused. Unit tests cover each refusal. Secret keys never reach the server.

## On-chain proof (Stellar testnet)

End-to-end run on December 30, 2026 through the live site:

- Family locks $25 USDC until release (claimable balance): f706d1c9eb671b3a2cbde8064fdaf28223e96286d0fbb29cad1775890f225d26
- Release day: wallet opened with 0 XLM, sponsored, gift claimed: 64ea56275bd9987b87b92bbeff2f173f28d7f313b40f493e0cce7ee672ac17c9
- MPP checkout, $6.00 bus pass: 8654949c8bc8dd388c52743bd0eed4bb8b49640d56bf64e6bff7444e1ffa0945
- MPP checkout, $8.00 meal: 917dc25810800129e8557c0ce6aa0594e10e63ace4acc3968651ebb8b2eddb46
- Demo family account opened: 86f83b8586d4c1059fc296f74aa7f0285554efc5728536c728694d588c3528d9
- Second run, shown in the demo video: lock 82ab6aa4e9eff99c27cb46d854971b17311caf3aa396c13413b293a930bb687b, claim 988492a97ce7c502c44f676e71b05aecbbd9c24d2107399370007ada65ac87c2, MPP $15.00 phone plan 54f4090e1452f95f49f238100ae4db11bc72a59399f48cb75a7a6773fed4cad3
- Operator: GCH76PYTO66AJ7KWLCXVVJAU4TVKBVELRRJ4TQU7FGFM72R7XRNDIUJL
- Test wallet (11 USDC, 0 XLM, sponsored): GBOJ5WV7JGM7UOPG6RABJLK7RCL4AAIQYBWJWDHLSWNQEQLLG4LTTQNL
- USDC SAC: CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
- Explorer: https://stellar.expert/explorer/testnet/tx/HASH

No custom Soroban contract is deployed; the app uses built-in Stellar features and the USDC asset contract through MPP.

## How to run

Live link: open https://release-day-wallet.vercel.app/family, tap "Open a test family wallet", lock a gift "In 3 minutes", open the kit, wait for the countdown, enter the PIN, claim, pay a merchant. No setup.

Locally: `npm install`, `npm test`, `npm run setup:testnet`, `npm run dev`, then POST `/api/admin/setup` with the printed token. Full steps, environment variables (no secrets) and an AGENTS.md are in the repo.

## What's mocked or unfinished

Testnet only. The three merchants are fictional names with real testnet accounts and real MPP endpoints. Family funding uses a demo wallet funded by the operator; no card on-ramp or cash-out yet. The PIN-sealed link is a prototype (a 6-digit PIN can be brute-forced offline by someone who has the link); the production path is a passkey smart account. MPP replay protection uses an in-memory store per server instance. No compliance layer (KYC, licensing or a licensed partner). No outside users yet.

## Team

James Hensley, founder of Reclaimed Ventures LLC, Conway, Arkansas.

## Roadmap

Passkey smart accounts; a reentry program pilot that prints kits during release planning; card on-ramp and cash-pickup off-ramp; a merchant kit; capped agent budgets so a case manager's assistant can pay for a bus pass or an ID fee through the same MPP endpoints.
