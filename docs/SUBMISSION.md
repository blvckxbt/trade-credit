# Trade Credit

**Solana Perps and Prediction Markets Hackathon · Main track**

[Public demo](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/) · [Standalone React widget](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/widget)

## Short pitch

Trade with your stocks. Trade Credit is an embeddable credit layer for decentralized perpetuals. The prototype shows how a self-custody trader can pledge SPYx, borrow USDC and fund a SOL perpetual without first selling the equity exposure. Trade Credit tracks the amount filled and the proceeds available to repay. When proceeds fall short, the remaining debt and pledged collateral stay visible.

## Project description

A holder can assemble this workflow manually across lending and perps interfaces. That leaves them to track steps, transfer amounts and recovery after partial fills or failed actions. Trade Credit gives the loan and trade a shared session, from quote through settlement and collateral release.

The public browser demo uses simulated positions and balances. The dashboard, standalone widget and SDK consumer use the same TypeScript core. A compatible DEX or wallet could use it to offer “Trade with Stocks” after verifying a venue adapter. The local execution proof uses existing Kamino lending and Phoenix trading programs.

## What to try

- Start the default $1,000 trade. A $200 profit repays $1,005 and returns $195 to the user. Release the collateral after repayment.
- Reset and select Loss. The close repays $700, leaves $305 due, and keeps 10 SPYx pledged. Repay separately with the demo wallet, then release the collateral.
- Try a borrow timeout and refresh. Reconcile what was confirmed and resume without borrowing twice.

## Approach

React, Vite, strict TypeScript, bigint base units, Vitest and Playwright. The SDK enforces quote expiry, session isolation and bounded order intent. A deterministic ledger reconstructs confirmed steps across reloads. See [integration evidence](INTEGRATION.md) and [local verification](../artifacts/evidence/verification.txt).

## Market context

Kraken Pro offers eligible xStocks as futures and margin collateral. Backpack credits eligible stocks and ETFs toward its exchange margin balance. Vanna’s testnet describes its own account-wide health model. These products establish comparable workflows. Trade Credit uses Kamino and Phoenix as separate risk engines and gives a DEX or wallet an SDK for a linked loan and trade. The potential ecosystem benefits are new credit demand for Kamino and new order flow for venues. User demand and volume remain unmeasured. [Kraken Pro](https://blog.kraken.com/product/xstocks/eligible-as-collateral-for-futures-and-margin) · [Backpack](https://backpack.exchange/about/stocks) · [Vanna risk disclosures](https://vanna.finance/risk/)

Potential revenue could come from eligible Phoenix Flight builder fees. The draft's 3-basis-point assumption yields $300 gross on $1M of routed notional as an illustration. Eligibility, rate, actual volume and costs are unverified. Borrowers would also face loan interest and venue fees or funding where applicable. [Phoenix builder fee documentation](https://www.phoenix.trade/learn/trade-perps-with-api)

## Current evidence and roadmap

The separate LiteSVM lab reads public mainnet state and executes deployed programs with synthetic funding. A 762-byte Kamino and Phoenix opening committed in LiteSVM. A later Phoenix failure rolled back both programs. After cooldown, a fixed partial repayment fit one simulated transaction. The recorded local closure repaid 9.988949 USDC, left 0.011052 USDC due and released the available collateral only after a separate wallet payment. The market snapshot is read-only. [Competition traces](COMPETITION.md) · [Lab versions and market provenance](SOLANA_LAB.md)

The offline SDK tests cover no fill, partial fill, delayed confirmations, stale inputs and liquidity limits. The local program proof covers confirmed fills, insufficient proceeds and Phoenix withdrawal cooldown. Live venue onboarding, live margin-credit timing, measured user time or signature savings and a third-party production integration remain unverified. [Public browser tests](../artifacts/evidence/final/browser-public.txt) · [SDK workflow tests](../tests/workflow.test.ts)

Roadmap covers eligible bridged xStocks settling on Solana before borrowing, additional adapters and more supported collateral. [Cross-chain roadmap](CROSS_CHAIN.md)

## 90-second walkthrough

“You can hold tokenized stocks and still lack the USDC to trade a perpetual. Selling part of the portfolio gives up that exposure. Borrowing manually leaves you to move funds, track two risks and reconcile the loan when you exit.

“Trade Credit gives that loan and trade one workflow. Start with SPYx, borrow USDC from Kamino and fund a SOL perp on Phoenix. Loan health and perp margin stay visible separately. Here’s the loss scenario in the browser demo. Closing the perp applies its proceeds and leaves the remaining debt on screen. The collateral stays pledged until there’s enough USDC to clear the loan.

“In a separate LiteSVM run, the deployed Kamino and Phoenix programs committed the opening in one local transaction. We recorded both state changes and tested rollback. We also executed the sequential close and repay with synthetic balances. The browser demo simulates trading and shows a read-only market snapshot.

“The same TypeScript core runs in this separate widget. A DEX or wallet can start with the SDK and verify its own adapter. Trade with your stocks. Don’t sell them.”

## Before submitting

- Add entrant and team details in the signed-in submission form. Confirm eligibility and payout requirements with the organizer. Confirm whether Phoenix service restrictions apply to any planned venue access. [Phoenix terms, section 2](https://www.phoenix.trade/terms-of-service)
- Use the public demo URL as the verified project link. Add a recording or repository URL if available and authorized for publication. The official public instructions accept at least one of a demo, repository or video link. [Contest checks](CONTEST.md)
- Submit by December 8 at 21:00 UTC, or December 9 at 07:00 Vladivostok time. [Official form](https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit)
