# Trade Credit Recording Script

**90 seconds | English | 1440 x 900 capture | Production URL: https://trade-credit.pages.dev/**

## Setup before recording

- Open two windows or three tabs in advance:
  1. `https://trade-credit.pages.dev/` (Public Landing, Demo Mode, and Header Live Wallet)
  2. `http://127.0.0.1:5173/#app` (Local `npm run dev:lab` switched to **Sandbox Trading (Local LiteSVM)**, VM already initialized to **Ready to trade** for smooth pacing)
  3. `https://trade-credit.pages.dev/widget` and `https://trade-credit.pages.dev/evidence`
- Keep the top-right mode badge visible in every shot (`DEMO` on public Demo Mode, `SANDBOX · LITESVM` in local Sandbox Trading).
- Use a test wallet or keep the shortened header address visible (`7xMo...1111`). Never show private keys or mainnet signing prompts.

## Shot-by-shot script (90s, ~210 words)

| Time | Mode badge | On screen | Voiceover (English) |
| --- | --- | --- | --- |
| 0-10s | DEMO | Landing at `trade-credit.pages.dev`. Click **Launch demo** (`/#app`). | "If you hold tokenized stocks on Solana, you still need USDC to trade perpetuals. Trade Credit unifies the collateral loan and perpetual trade in one workspace." |
| 10-28s | DEMO (Header Live Wallet) | Click **Connect wallet** in the top-right header -> **Connect Phantom**. Show shortened address, copy control, and the collapsible read-only portfolio showing real mainnet xStocks (for example AMZNx or SPYx), collateral availability status, and finalized slot. Collapse the portfolio. | "Connecting Phantom or Solflare right in the header reads actual xStocks on Solana mainnet at a finalized slot, with no signature and no mainnet execution. Real wallet holdings stay strictly separate from demo and test funds." |
| 28-48s | SIMULATED (Demo Mode) | Select **Loss**, click **Review & trade** -> **Trade with stocks**. Show `20.1% / 60% liquidation LTV` and the separate Collateral and Perp risk cards. Click **Close & repay** -> **Confirm close & repay**, showing `$305.00` remaining debt and `10.00 SPYx` still pledged. | "In Demo Mode, synthetic SPYx funds a simulated SOL perpetual. LTV and both liquidation risks stay separate. When this trade loses three hundred dollars, seven hundred repays the loan, three hundred and five remains due, and SPYx stays pledged until cleared." |
| 48-74s | REAL (Sandbox Trading · Local LiteSVM) | Switch to local `Sandbox Trading (Local LiteSVM)` (`SANDBOX · LITESVM` badge). Click **Review & Open** -> **Confirm Borrow & Open** (show 1 SPYx pledged, 10 USDC Kamino debt, 0.01 SOL long on Phoenix, real Kamino VM LTV). Click **Close & Repay** (show Phoenix cooldown slot warp and `$0.011052` residual debt + explicit synthetic top-up notice), then **Repay Residual & Release SPYx**. Expand technical program logs briefly. | "Locally, Sandbox Trading runs deployed Kamino and Phoenix bytecode inside one persistent LiteSVM VM with synthetic test funds. Borrowing and opening commit atomically in one 762-byte transaction after verifying rollback. Closing runs sequentially across the Phoenix cooldown, surfaces the residual debt, and releases SPYx once cleared." |
| 74-84s | REAL SDK + Public Evidence | Flash `/evidence` (downloadable JSON trace) and `/widget` (independent React widget + mainnet market snapshot). | "Judges can download the full program logs on Technical Evidence, or embed the same TypeScript SDK via the standalone React widget." |
| 84-90s | Closing | Return to `trade-credit.pages.dev` with URL visible. | "Trade Credit. Trade with your stocks. Do not sell them upfront." |

## Boundary reminders (do not overclaim in narration)

- **REAL:** TypeScript SDK core, read-only Phantom/Solflare Wallet Standard header connection + mainnet xStocks balance API, and step-by-step local LiteSVM execution of deployed Kamino and Phoenix bytecode with synthetic fixture funds.
- **SIMULATED:** Browser Demo Mode and Widget trades, synthetic balances, LTV/liquidation stress scenarios, and session recovery.
- **NOT IMPLEMENTED:** Mainnet transaction signing or deposits, live user Kamino/Phoenix positions, configurable parameters inside LiteSVM Sandbox, atomic full Close & Repay, and cross-chain ingress.
