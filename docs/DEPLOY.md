# Deployment and local test

## Vercel

The repository root is a Vercel Vite project. Use Node.js **24.x**, the checked-in `vercel.json` and the default root directory. The configuration runs `npm ci`, builds the three HTML entries, runs the release security check and serves `dist`. Vercel exposes `api/wallet-balances.ts` as a standard Node function. It runs outside the client bundle. The local Vercel CLI build produced a Node 24 function and the three static pages. [Build output](../artifacts/evidence/wallet-audit/vercel-build.txt) · [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js)

Import the repository or link the local root with `vercel link` after signing in. Use `vercel deploy` for a preview when authorized. Optional `TRADE_CREDIT_READ_RPC` is a server-side environment variable in Vercel. Use the complete HTTPS mainnet RPC URL. Leave it unset to use the public Solana RPC. If the endpoint returns rate limits during concurrent access, use the authorized RPC provider through this variable. Avoid the `VITE_` prefix for credentials.

| URL | Behavior |
| --- | --- |
| `/#app` | Judge Demo Mode with a synthetic wallet |
| `/widget.html` | Standalone demo widget and captured mainnet market snapshot |
| `/wallet.html` | Phantom and Solflare via Wallet Standard, read-only xStocks |
| `/api/wallet-balances?address=<public-address>` | GET only, finalized Token-2022 holdings from mainnet |

On the preview, open both extensions in turn, approve connection with a test or empty account, switch account, refresh balances and disconnect. No payment or signing prompt is expected. Run `TRADE_CREDIT_URL=https://your-preview.vercel.app npm run test:e2e` to verify the app and widget after deployment.

## Local LiteSVM

```sh
npm ci
npm --prefix scripts/solana ci
(cd scripts/solana && npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json)
npm run dev:lab
```

Open [local program execution](http://127.0.0.1:5173/lab.html). Run the fixed workflow to execute the deployed programs in LiteSVM. Download the run's JSON from the browser or open `artifacts/evidence/local-ui/<run-id>/`. The endpoint accepts same-origin requests on loopback with an empty body. It is absent from the Vercel build. For an alternate read-only RPC, set `TRADE_CREDIT_READ_RPC` in the local server process environment before launch.

## Existing public demo

The competition release remains public on ChatGPT Sites. It contains the original offline dashboard and widget. [Public demo](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/) · [Standalone widget](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/widget) · [Seven public browser checks](../artifacts/evidence/final/browser-public.txt)

For local verification of the updated build, run `npm ci`, `npm run build`, then `npm run demo`. Vite preview serves `dist` and the wallet balance route at [local port 4173](http://127.0.0.1:4173). Hash navigation needs no rewrite. Plain static hosting can serve Demo Mode and the widget. Wallet balances require the Node function.

To serve the artifact offline, extract `artifacts/release/trade-credit-demo.zip` and run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. Open the [demo](http://127.0.0.1:4173) or [widget](http://127.0.0.1:4173/widget.html).
