# Trade Credit Recording Script

**90 seconds | English | 1440 x 900 capture | Production URL: https://trade-credit.pages.dev/**

## Setup before recording

- Open four browser tabs in advance:
  1. `https://trade-credit.pages.dev/` (Landing and Demo Mode)
  2. `https://trade-credit.pages.dev/wallet` (Live Wallet, read only)
  3. `https://trade-credit.pages.dev/evidence` (Technical Evidence and JSON trace)
  4. `https://trade-credit.pages.dev/widget` (Standalone React widget)
- Keep the environment label visible in every shot (`DEMO`, `Live Wallet · Solana mainnet · Read only`, `Local Protocol Execution · LiteSVM`).
- Use only a test wallet or crop the public address in Live Wallet. Never display private keys or signing prompts.
- Keep spoken numbers tied strictly to their environment (Demo Mode vs Live Wallet vs Local LiteSVM).

## Shot-by-shot script (90s, ~205 words)

| Time | Mode label | On screen | Voiceover (English) |
| --- | --- | --- | --- |
| 0-12s | DEMO | Landing at `trade-credit.pages.dev`. Scroll briefly to show `xStocks -> Kamino -> Phoenix` and execution modes. | "If you hold tokenized stocks on Solana, you still need USDC to trade perpetuals. Trade Credit gives the collateral loan and the perpetual trade one shared workflow." |
| 12-34s | SIMULATED (Demo Mode) | Click **Launch demo** (`/#app`). Select **Loss**, click **Review & trade**, then **Trade with stocks**. Point briefly to `20.1% / 60% liquidation LTV` and the separate Collateral risk and Perp margin risk cards. Click **Close & repay** -> **Confirm close & repay**. | "In Demo Mode, synthetic SPYx funds a simulated SOL perpetual. LTV and both liquidation risks stay visible separately. When this example loses three hundred dollars, seven hundred USDC goes toward the loan. Three hundred and five stays due, and the ten SPYx remain pledged until cleared." |
| 34-48s | REAL (Live Wallet, read only) | Switch to `/wallet` on HTTPS. Connect Phantom or Solflare (no signing prompt). Show authorized account, xStocks holdings (or empty state), and finalized Solana slot. | "Live Wallet connects Phantom or Solflare through Wallet Standard to read actual xStocks on Solana mainnet. It only authorizes the public address with no signature, and reads balances at a finalized slot." |
| 48-72s | REAL (Local LiteSVM proof) | Switch to `/evidence`. Highlight `762 bytes · 359,412 CU`, `25 accounts preserved`, and sequential settlement (`9.988949 USDC repaid`, `0.011052 USDC still due`). | "Separately, deployed Kamino and Phoenix programs committed the joint opening in one local LiteSVM transaction: 762 bytes and 359,412 compute units. A forced Phoenix failure rolled back all 25 checked accounts. Settlement ran sequentially, and a fixture wallet cleared the small residual debt to release collateral." |
| 72-83s | REAL SDK + SIMULATED trade | Click **Download Kamino and Phoenix JSON**, briefly show the JSON trace, then switch to `/widget` showing the independent React widget and captured mainnet market snapshot. | "Judges can download the full program logs and before-and-after state, or reproduce the run locally. The standalone React widget runs the same TypeScript SDK core in Demo Mode." |
| 83-90s | Closing | Return to `trade-credit.pages.dev` landing with URL clearly visible in the address bar. | "Trade Credit. Trade with your stocks. Do not sell them upfront." |

## Fallback line (if recording without an xStocks-funded wallet)

At 34-48s, connect an empty test wallet on `/wallet` to show the read-only empty state and finalized slot, or show the verified public SPYx API response (`/api/wallet-balances`), and say:

> "Live Wallet connects Phantom or Solflare read only with no signature, and the production balance API verified SPYx holdings on Solana mainnet at a finalized slot."

## Boundary reminders (do not overclaim in narration)

- **REAL:** TypeScript SDK core, read-only Phantom/Solflare Wallet Standard connection + mainnet xStocks balance API, and local LiteSVM execution of deployed Kamino and Phoenix bytecode with synthetic balances.
- **SIMULATED:** Browser Dashboard and Widget trading, quotes, LTV/liquidation stress scenarios, and session recovery.
- **NOT IMPLEMENTED:** Mainnet trading/signing, live user Kamino/Phoenix positions, atomic full Close & Repay, and cross-chain ingress.
