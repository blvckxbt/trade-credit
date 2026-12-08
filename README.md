# Trade Credit

**Use tokenized stocks as collateral to access perpetual markets without selling them upfront.**

A self-custody trader who wants to fund a perp from tokenized equities has to manage the loan, the margin account and repayment across venues. Trade Credit shows the full workflow with one session: pledge SPYx, borrow USDC, trade a SOL perpetual, and repay from the actual proceeds. Debt and margin stay visible independently.

This is a **Solana hackathon prototype**. Demo Mode runs the trading workflow with synthetic balances. Live Wallet connects Phantom or Solflare directly inside the Dashboard (header control and **Live Wallet** tab) to read actual xStocks from mainnet without signing. Locally (`npm run dev:lab`), Sandbox Trading runs deployed Kamino and Phoenix bytecode step by step inside a persistent LiteSVM VM with synthetic test funds. The project has no affiliation with either protocol.

[Open Trade Credit](https://trade-credit.pages.dev/#app) · [Live Wallet tab](https://trade-credit.pages.dev/#wallet) · [Standalone widget](https://trade-credit.pages.dev/widget) · [Technical Evidence](https://trade-credit.pages.dev/evidence)

![Trade Credit dashboard](artifacts/evidence/final/screens/02-dashboard-desktop.png)

## What the proof established

Kamino and Phoenix committed the joint opening in a single 762-byte transaction inside LiteSVM. A later Phoenix instruction failure rolled back both legs. Close & Repay remains sequential in the demo workflow. A fixed partial repayment fit an atomic simulation after cooldown, while full repayment from the tested trade proceeds failed.

Demo Mode and the standalone widget use the offline adapter. Live Wallet reads finalized xStocks for the authorized account. Technical Evidence includes the browser-triggered program trace and reproducible commands. [Download the recorded trace](public/evidence/litesvm-run.json) · [Implementation audit](docs/IMPLEMENTATION_AUDIT.md) · [Dependency audit](docs/AUDIT.md) · [Submission brief](docs/SUBMISSION.md)

## Run

Use Node 22.12+ or 24, and the locked npm dependencies.

```sh
npm ci
npm run dev         # http://127.0.0.1:5173
npm run typecheck
npm run lint
npm test
npm run example
npm run pack:sdk
npm run build
npm run verify:release
npm run demo        # http://127.0.0.1:4173
```

Open `/#app` and switch to **Live Wallet (Read Only)** (or click **Connect wallet** in the header) to connect Phantom or Solflare and read xStocks holdings. Run `npm run dev:lab` with the lab dependencies and program cache installed, open `http://127.0.0.1:5173/#app`, and switch to **Sandbox Trading (Local LiteSVM)** to run the step-by-step Kamino and Phoenix workflow. Run `npx playwright install chromium`, then `npm run test:e2e` after building. You can point `TRADE_CREDIT_CHROME` to an installed Chromium executable. [Cloudflare Pages, Vercel and local execution](docs/DEPLOY.md)

## Try a trade

Launch the demo. Review a $1,000 loan against $5,000 of SPYx, then confirm a $2,000 SOL-PERP long at 2×. Close and repay. Switch scenarios using **Reset demo** and the **Scenario lab**.

| Scenario | Available USDC | Repaid | Remaining debt | USDC returned |
| --- | ---: | ---: | ---: | ---: |
| Profit +$200 | 1,200 | 1,005 | 0 | 195 |
| Loss −$300 | 700 | 700 | 305 | 0 |
| No fill | 1,000 | 1,000 | 5 | 0 |

Release the collateral after full repayment, or apply demo wallet USDC to the residual debt. For recovery, try **Borrow confirmation times out**, refresh the page, then **Reconcile session**. It restores confirmed actions without repeating the loan.

## How it works

```mermaid
flowchart LR
  UI[React dashboard] --> SDK[Trade Credit TypeScript SDK]
  CLI[Independent CLI consumer] --> SDK
  SDK --> QA[Quote and isolation checks]
  SDK --> Steps[Reviewed sequential workflow]
  QA --> Demo[Offline lending and perps models]
  Steps --> Demo
  Demo --> Ledger[Confirmed synthetic ledger]
  Ledger --> SDK
```

The [SDK](docs/SDK.md) exposes quote, open and close plans, status and reconciliation. The dashboard and [standalone consumer](examples/dex-integration/demo.ts) use the same SDK. Run `npm run example` to reproduce profit and loss through the public module. [Verification logs](artifacts/evidence/verification.txt)

## Integration and limits

- **DEMO** supports one synthetic SPYx/USDC/SOL-PERP session, long and short at 1× or 2×, fill and settlement failures, and explicit recovery.
- **LOCAL INTEGRATION** executes with fixture signers in LiteSVM. **LIVE READ ONLY** reads connected wallet holdings. The [widget example](widget.html) displays a captured market snapshot separately from its synthetic trade session. [Solana lab and evidence](docs/SOLANA_LAB.md)
- **Cross-chain ingress** is a [roadmap item](docs/CROSS_CHAIN.md). An eligible xBridge transfer would settle on Solana before borrowing.
- Collateral and perp margin face separate liquidation conditions. The loan can survive a loss of all trading margin. The demo models simplified rates, price bounds and P&L, and uses zero fees and funding. This prototype is unaudited. See [risk model](docs/RISK.md).

[Kamino lending SDK](https://github.com/Kamino-Finance/klend-sdk) · [Phoenix Perps SDK](https://github.com/Ellipsis-Labs/rise-public) · [SPYx issuer](https://assets.backed.fi/products/sp500-xstock) · [Solana hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)
