# Trade Credit

**Solana Perps and Prediction Markets Hackathon · Main track**

## Short pitch

Trade with your stocks. Trade Credit shows how a self-custody trader could pledge tokenized SPYx, borrow USDC, and access a SOL perpetual without first selling their equity exposure. When the trade is closed, Trade Credit records what actually filled and how much is available to repay. If proceeds fall short, the remaining debt and locked collateral stay visible.

## Project description

A holder can assemble this workflow manually across lending and perps interfaces. That leaves them to track steps, transfer amounts and recovery after partial fills or failed actions. Trade Credit gives the loan and trade a shared session, from quote through settlement and collateral release.

The prototype runs locally with simulated positions and balances. Its intended Solana path is SPYx → Kamino USDC borrowing → Phoenix SOL-PERP. Today the dashboard and standalone consumer use the same TypeScript SDK. A compatible trading interface or wallet could use that SDK to offer “Trade with Stocks” after venue adapters are verified. The design uses existing lending and trading venues, with no new lending pool, exchange or custody system.

## What to try

- Start the default $1,000 trade. A $200 profit repays $1,005 and returns $195 to the user. Release the collateral after repayment.
- Reset and select Loss. The close repays $700, leaves $305 due, and keeps 10 SPYx pledged. Repay separately with the demo wallet, then release the collateral.
- Try a borrow timeout and refresh. Reconcile what was confirmed and resume without borrowing twice.

## Approach

React, Vite, strict TypeScript, bigint base units, Vitest and Playwright. The SDK enforces quote expiry, session isolation and bounded order intent. A deterministic ledger reconstructs confirmed steps across reloads. See [integration evidence](INTEGRATION.md) and [local verification](../artifacts/evidence/verification.txt).

The fit for Solana comes from tokenized equities, a lending market and on-chain perps on the same chain. Centralized multi-asset margin solves the funding problem inside the exchange account. Vanna is a close comparable with pooled credit and unified cross-margin, and its own materials list Kamino and Phoenix in its test environment. Trade Credit scopes a single existing loan to one trade lifecycle and exposes it for embedding. [Vanna overview](https://vanna.finance/) · [Vanna risk disclosures](https://vanna.finance/risk/)

## Current evidence and roadmap

**End-to-end offline simulation.** A separate local lab reads public mainnet account state and executes the lending and trading sequence in one LiteSVM with deployed program code and synthetic funding. The atomic opening was simulated using an activated local ALT. Mainnet execution and production wallet onboarding remain outside this build. [Integration evidence](SOLANA_LAB.md) No protocol affiliation or endorsement. Permission and market compatibility checks are the next milestone. Future xBridge ingress would allow eligible xStock transfers to settle on Solana before borrowing. That is a roadmap item.

## Before submitting

Confirm eligibility and payout requirements with the organizer. Publish a demo, repo or video with the owner's authorization and paste an actual link in the form. Register and submit on the [official portal](https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit) by December 8, 21:00 UTC. See [contest checks](CONTEST.md).
