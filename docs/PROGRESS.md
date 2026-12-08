# Progress

## Final UX unification and production release

Moved Phantom and Solflare connection into the shared Dashboard header (`HeaderWallet`) with shortened address, copy button, and a collapsible read-only xStocks portfolio showing collateral availability (`Verified reserve · Read only` for SPYx, `xStock held · Not wired` for AMZNx/other issuer xStocks, frozen account alerts). Unified local `Sandbox Trading (Local LiteSVM)` with Demo Mode's `Collateral` and `Trade ticket` layout, added `Review & Open` modal, real Kamino VM LTV from on-chain oracle & VM debt, explicit Phoenix cooldown slot-warp and residual top-up disclosures, lifecycle progress strip, and collapsed program logs. Fixed `Skip to content` scroll visibility, RPC error styling, global mode badge sync, and stale `/lab.html` links. Redeployed Cloudflare Pages (`https://trade-credit.pages.dev/`) — **12/12 Playwright E2E tests** and **35/35 unit tests** passed, with LiteSVM fully excluded from production. [Production](https://trade-credit.pages.dev/) · [Implementation audit](IMPLEMENTATION_AUDIT.md)

## Cloudflare Pages production

Cloudflare Pages serves the full interface, the reviewed evidence trace and one read-only wallet function. The Helius credential is an encrypted production binding. The production API verified finalized SPYx holdings, and the published evidence matched the reviewed SHA-256. The local execution endpoint stays outside the deployment. [Production](https://trade-credit.pages.dev/) · [HTTPS route and RPC verification](../artifacts/evidence/cloudflare/public-http.txt) · [Deployment](DEPLOY.md)

## Final publication package

Technical Evidence presents the confirmed opening, rollback and sequential settlement and links to the reviewed JSON. The local tests cover the four pages and download integrity. The final Vercel build has four static pages and one read-only balance function. The local execution endpoint stays on localhost. Official Phantom 26.45.0 and Solflare 2.44.2 registered through Wallet Standard in clean Chromium profiles on localhost. Wallet approval on the public Vercel domain still requires an active deployment. [Recorded trace](../public/evidence/litesvm-run.json) · [Video script](DEMO_SCRIPT.md)

## Wallet and browser replay audit

Wallet reads xStocks on Solana mainnet through a read-only API after Phantom or Solflare authorizes an address. Demo Mode stays offline. A separate local page executed the fixed Kamino and Phoenix cycle in LiteSVM, including an atomic opening, rollback and sequential settlement. Vercel configuration serves the wallet balance API while keeping the local runner and its dependencies out of the deployment. Real extension approval on the eventual deployed HTTPS origin remains to be verified. [Capability matrix](IMPLEMENTATION_AUDIT.md) · [Vercel and local setup](DEPLOY.md)

## Competition release

Atomic opening committed in LiteSVM. Rollback preserved both ledger states, and atomic settlement was evaluated before and after the withdrawal cooldown. The independent SDK package and browser release passed verification. The [competition evidence](COMPETITION.md) records current results.

## Solana follow-up

The original offline dashboard and CLI remain compatible. The `integration/solana` branch adds public market reads, official SDK instruction building, independent and joint LiteSVM execution, an atomic opening simulation using a real local ALT, and a separately tested React widget. Mainnet writes and production onboarding have not been attempted. [Current evidence](SOLANA_LAB.md)

## Original offline-MVP verification

Verified on December 7, 2026 in Vladivostok time. The submission deadline is December 9 at 07:00 local time. See [contest checks](CONTEST.md).

| Gate | Status | Evidence / next action |
| --- | --- | --- |
| P0 Sources and environment | PARTIAL | Deadline, public signup instructions, sources and actual SDK release manifests verified. The submission form requires login. Protocol access and organizer eligibility are unconfirmed. |
| P1 Technical spike | BLOCKED | Level D. Published types and candidate lending path verified statically. SDK builders, account snapshots, isolated onboarding, joint/local transactions and atomicity are blocked on permission and compatible fixtures. [Integration matrix](INTEGRATION.md) · [SDK package observations](../artifacts/evidence/sdk-packages.txt) |
| P2 Risk engine | PASS | Demo quote gates, bigint base units, amount and price bounds, scope checks, confirmed repayment and liquidation scenarios. See unit test results below. |
| P3 Demo adapter | PASS | Deterministic profit, loss, no/partial fill and interrupted/unknown workflow. Replay after reload and no duplicate borrow are tested. |
| P3A SDK | PASS | React app and independent CLI run the same SDK against synthetic adapters. `npm run example` asserts both settlement outcomes. [SDK documentation](SDK.md) |
| P3B Cross-chain | TODO | Optional work deferred. [Roadmap](CROSS_CHAIN.md) |
| P4 UI | PASS | English landing, dashboard, review dialog, mobile result, scenario controls, risk notices, journal and builder notes. Tested at desktop 1440 and mobile 390. [Screenshots](../artifacts/screenshots/) |
| P5 Quality | PARTIAL | Typecheck, lint, 24 unit and 4 browser tests, build and npm audit passed. Provider instruction/account validation remains unavailable under P1. CI is configured locally and has no hosted run. |
| P6 Handoff build | PASS | Static handoff verified. Preview returned HTTP 200 on loopback. Portable `dist` archive verified. Public deployment requires authorization. [Instructions](DEPLOY.md) · [dist checks](../artifacts/evidence/dist-check.txt) |
| P7 Submission package | PARTIAL | English pitch, 85–90s demo script, screenshots, architecture diagram and logs prepared. A public entry link, eligibility confirmation and the authenticated form are owner actions. [Pitch](SUBMISSION.md) · [Script](DEMO_SCRIPT.md) |
| P8 Acceptance | PARTIAL | Clean install, dev tooling, build, profit/loss, offline mobile and recovery verified. Real integration and the live submission are outstanding. [Full local verification](../artifacts/evidence/verification.txt) |

## Reproduce

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run example
npm run build
npm run test:e2e
npm audit
```

Local acceptance used Node 22.23.5 and npm 10.9.9. `npm ci` was run with the populated offline cache. Browser tests used local Chrome and required local loopback access. The mobile loss path ran with external requests blocked and the browser explicitly offline after page load. [Audit output](../artifacts/evidence/npm-audit.json)

The initial cached toolchain audit reported 16 advisories. Vite, Vitest, ESLint, TypeScript tooling and cross-spawn were updated, and the final full npm audit returned zero findings. Vite emits a non-blocking client directive warning from lucide-react. Static checks found no common private key patterns, provider API keys or production RPC endpoints in the output.

## Before the deadline

- Confirm applicant eligibility, payout conditions and whether the organizer will accept the current evidence level. Confirm protocol permission separately before entering either service.
- Choose one actual entry link, such as a hosted demo, repo or demo video. The offline archive and recording script are ready. The owner authorizes publication.
- Register, sign in, check any form-only requirements and submit under the main track. The public deadline is December 8, 21:00 UTC.
