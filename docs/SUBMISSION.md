# Trade Credit

**Solana Perps and Prediction Markets Hackathon · Main track**

[Public demo](https://trade-credit.pages.dev/) · [GitHub repository](https://github.com/blvckxbt/trade-credit) · [Live Wallet tab](https://trade-credit.pages.dev/#wallet) · [Standalone React widget](https://trade-credit.pages.dev/widget) · [Technical Evidence and JSON](https://trade-credit.pages.dev/evidence)

## Short pitch

Trade with your stocks. Trade Credit is an embeddable credit layer for decentralized perpetuals. The prototype shows how a self-custody trader can pledge SPYx, borrow USDC and fund a SOL perpetual without first selling the equity exposure. Trade Credit tracks the amount filled and the proceeds available to repay. When proceeds fall short, the remaining debt and pledged collateral stay visible.

## Project description

A holder can assemble this workflow manually across lending and perps interfaces. That leaves them to track steps, transfer amounts and recovery after partial fills or failed actions. Trade Credit gives the loan and trade a shared session, from quote through settlement and collateral release.

**Demo Mode** runs the trading workflow with simulated positions and balances. The dashboard, standalone React widget and independent consumer use the same TypeScript SDK core. **Live Wallet** connects Phantom or Solflare directly inside the Dashboard (header control and **Live Wallet** tab) through Wallet Standard and reads finalized xStocks balances from Solana mainnet without signing. **Sandbox Trading (Local LiteSVM)** runs deployed Kamino and Phoenix bytecode step by step inside a persistent local VM (`npm run dev:lab`) with synthetic fixture balances. All application code, SDK modules, UI, tests, and local LiteSVM proofs were built during this hackathon. [Capability matrix](IMPLEMENTATION_AUDIT.md)

### Scope transparency (REAL vs SIMULATED vs NOT IMPLEMENTED)

- **REAL:** TypeScript SDK core (quote checks, session isolation, workflow planning, reconciliation), standalone React widget shell, Header Live Wallet read-only Phantom/Solflare Wallet Standard integration + Solana mainnet xStocks balance API (`/api/wallet-balances`, verified live with Phantom and AMZNx on production), and step-by-step local LiteSVM execution (`Initialize` -> `Atomic Open` -> `Close & Cooldown` -> `Repay` -> `Release`) of deployed Kamino Lend and Phoenix Rise bytecode with synthetic fixture funds.
- **SIMULATED:** Browser Demo Mode and Widget trades, synthetic SPYx/USDC balances, LTV (`60%` demo liquidation LTV) and liquidation stress scenarios, partial/no fills, and interruption recovery flows.
- **NOT IMPLEMENTED:** Mainnet signing or live trading transactions, live user Kamino obligations or Phoenix trader positions, editable collateral/leverage parameters inside LiteSVM Sandbox, atomic full Close & Repay, and cross-chain ingress (kept on roadmap).

## What to try

- Start the default $1,000 trade. A $200 profit repays $1,005 and returns $195 to the user. Release the collateral after repayment.
- Reset and select Loss. The close repays $700, leaves $305 due, and keeps 10 SPYx pledged. Repay separately with the demo wallet, then release the collateral.
- Try a borrow timeout and refresh. Reconcile what was confirmed and resume without borrowing twice. Also test **Stress perp to liquidation** or **Simulate SPYx drop to $50.00** under **Fill & failure settings** to inspect separate collateral and perp liquidation behavior.

## Approach

React, Vite, strict TypeScript, bigint base units, Vitest and Playwright. The SDK enforces quote expiry, session isolation and bounded order intent. A deterministic ledger reconstructs confirmed steps across reloads. See [integration evidence](INTEGRATION.md) and [local verification](../artifacts/evidence/verification.txt).

## Market context

Kraken Pro offers eligible xStocks as futures and margin collateral. Backpack credits eligible stocks and ETFs toward its exchange margin balance. Vanna’s testnet describes its own account-wide health model. These products establish comparable workflows. Trade Credit uses Kamino and Phoenix as separate risk engines and gives a DEX or wallet an SDK for a linked loan and trade. The potential ecosystem benefits are new credit demand for Kamino and new order flow for venues. User demand and volume remain unmeasured. [Kraken Pro](https://blog.kraken.com/product/xstocks/eligible-as-collateral-for-futures-and-margin) · [Backpack](https://backpack.exchange/about/stocks) · [Vanna risk disclosures](https://vanna.finance/risk/)

Potential revenue could come from eligible Phoenix Flight builder fees. The draft's 3-basis-point assumption yields $300 gross on $1M of routed notional as an illustration. Eligibility, rate, actual volume and costs are unverified. Borrowers would also face loan interest and venue fees or funding where applicable. [Phoenix builder fee documentation](https://www.phoenix.trade/learn/trade-perps-with-api)

## Current evidence and roadmap

The browser-triggered LiteSVM run committed a **762-byte opening at ~359,000 CU**. Kamino recorded the collateral and loan, and Phoenix recorded a filled SOL position. A separate rejected transaction preserved the state of all 25 checked accounts. The fee payer paid its local fee. Two local LiteSVM settlement scenarios are verified with real Kamino and Phoenix bytecode:

- **Loss / Residual Debt Regression (default Rise spread):** Reduce-only close and withdrawal returned `9.988949 USDC`, leaving `0.011052 USDC` due with SPYx still pledged until an explicit fixture wallet top-up cleared the obligation and released `0.99999999 SPYx`.
- **Profit Scenario (controlled local test market):** After the atomic opening, the local fixture market maker (`orderbookTrader`) cancelled prior levels and posted a controlled `$165.00` SOL bid on the local Phoenix orderbook (not a live market fill). Real Phoenix reduce-only close and withdrawal returned **`10.143895 USDC`** (`+$0.143895` realized P&L), repaying **100% of Kamino debt directly from trade proceeds with zero synthetic USDC top-up**, releasing **`0.99999999 SPYx`**, and keeping **`$0.143895 USDC`** net profit in the test wallet (`0.018866 SOL` net local fees/rent). [Download the recorded trace](../public/evidence/litesvm-run.json) · [Local Profit JSON](../artifacts/evidence/local-sandbox/profit-litesvm.json) · [Local Loss Regression JSON](../artifacts/evidence/local-sandbox/loss-regression-litesvm.json) · [Lab versions and market provenance](SOLANA_LAB.md)

The balance API verified actual SPYx and other xStocks at a finalized mainnet slot on a public address. Browser tests cover the Phantom and Solflare Wallet Standard interface, account changes, disconnect and the absence of signing calls. The TypeScript tests cover no fill, partial fill, delayed confirmations, stale inputs and liquidity limits in Demo Mode. Venue onboarding and trading on mainnet remain outside this submission. [Wallet audit](IMPLEMENTATION_AUDIT.md) · [Wallet RPC evidence](../artifacts/evidence/wallet-audit/wallet-live-public-address.json) · [SDK workflow tests](../tests/workflow.test.ts)

Roadmap covers eligible bridged xStocks settling on Solana before borrowing, additional adapters and more supported collateral. [Cross-chain roadmap](CROSS_CHAIN.md)

## Recording

The 90-second script covers the synthetic loss case, read-only wallet and actual local execution in separate shots. [Recording script](DEMO_SCRIPT.md)

## Before submitting

- Add entrant and team details in the signed-in submission form. Confirm eligibility and payout requirements with the organizer. Confirm whether Phoenix service restrictions apply to any planned venue access. [Phoenix terms, section 2](https://www.phoenix.trade/terms-of-service)
- Use the public demo URL as the verified project link. Add a recording or repository URL if available and authorized for publication. The official public instructions accept at least one of a demo, repository or video link. [Contest checks](CONTEST.md)
- Submit by December 8 at 21:00 UTC, or December 9 at 07:00 Vladivostok time. [Official form](https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit)
