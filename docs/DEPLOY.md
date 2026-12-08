# Deployment and local test

## Cloudflare Pages

The Cloudflare target uses free Pages Direct Upload. Vite builds the existing interface and Technical Evidence. A single Pages Function handles `/api/wallet-balances`. The route configuration serves the remaining pages and the JSON trace as static assets. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/)

Production is available at [trade-credit.pages.dev](https://trade-credit.pages.dev/). HTTPS checks verified each page, a finalized SPYx balance through Helius and the exact evidence JSON. [Public route checks](../artifacts/evidence/cloudflare/public-http.txt)

```sh
npm ci
npm run build:pages
npx wrangler@4.171.1 pages dev artifacts/release/cloudflare-pages --ip 127.0.0.1
```

In the deployed project's production environment, set `HELIUS_API_KEY` as an encrypted secret in **Settings → Variables and Secrets** or provide it through the interactive CLI prompt below. Set a separate preview secret only if a preview needs live balances. Wrangler reads a git-ignored `.dev.vars` in local development. [Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

```sh
npx wrangler@4.171.1 pages secret put HELIUS_API_KEY --project-name trade-credit
npx wrangler@4.171.1 pages deploy artifacts/release/cloudflare-pages --project-name trade-credit --branch main
```

The Pages function accepts only a GET with one valid Solana address. Its Helius destination is fixed to mainnet. The only RPC methods are `getGenesisHash` and `getTokenAccountsByOwner`. Redirects are rejected. Responses use `Cache-Control: no-store`. Missing secret configuration returns HTTP 503. Demo Mode, the widget and Technical Evidence retain `connect-src 'none'`. Live Wallet retains `connect-src 'self'`.

Pages serves the HTML entries at clean URLs and redirects the original `.html` links to their equivalents. `/#app` continues to use hash navigation. The endpoint for local LiteSVM stays in the localhost-only Vite lab. [Pages URL behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/)

## Vercel compatibility

The repository root is a Vercel Vite project. Use Node.js **24.x**, the checked-in `vercel.json` and the default root directory. The configuration runs `npm ci`, builds four HTML entries, checks the release and serves `dist`. Vercel exposes `api/wallet-balances.ts` as a Node function outside the client bundle. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js)

Import the repository or link the local root with `vercel link` after signing in. Use `vercel deploy` for a preview when authorized. Optional `TRADE_CREDIT_READ_RPC` is a server-side environment variable in Vercel. Use the complete HTTPS mainnet RPC URL. Leave it unset to use the public Solana RPC. If the endpoint returns rate limits during concurrent access, use the authorized RPC provider through this variable. Avoid the `VITE_` prefix for credentials.

| URL | Behavior |
| --- | --- |
| `/#app` | Judge Demo Mode with a synthetic wallet |
| `/widget.html` or `/widget` on Pages | Standalone demo widget and captured mainnet market snapshot |
| `/wallet.html` or `/wallet` on Pages | Phantom and Solflare via Wallet Standard, read-only xStocks |
| `/evidence.html` or `/evidence` on Pages | Technical Evidence, downloadable LiteSVM trace and replay instructions |
| `/api/wallet-balances?address=<public-address>` | GET only, finalized Token-2022 holdings from mainnet |

On the preview, open both extensions in turn, approve connection with a test or empty account, switch account, refresh balances and disconnect. No payment or signing prompt is expected. Run `TRADE_CREDIT_URL=https://your-preview.vercel.app npm run test:e2e` to verify the app and widget after deployment.

## Local LiteSVM

```sh
npm ci
npm --prefix scripts/solana ci
(cd scripts/solana && npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json)
npm run dev:lab
```

Open [Dashboard Sandbox Trading](http://127.0.0.1:5173/#app) and switch to **Sandbox Trading (Local LiteSVM)** to execute deployed Kamino and Phoenix programs step by step inside a persistent LiteSVM VM. Download the run's JSON from the browser or open `artifacts/evidence/local-ui/<run-id>/`. The local sandbox and legacy `/lab.html` endpoints accept same-origin requests on loopback with an empty body and stay completely outside production. For an alternate read-only RPC, set `TRADE_CREDIT_READ_RPC` in the local server process environment before launch.

## Existing public demo

The competition release remains public on ChatGPT Sites. It contains the original offline dashboard and widget. [Public demo](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/) · [Standalone widget](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/widget) · [Seven public browser checks](../artifacts/evidence/final/browser-public.txt)

For local verification of the updated build, run `npm ci`, `npm run build`, then `npm run demo`. Vite preview serves `dist` and the wallet balance route at [local port 4173](http://127.0.0.1:4173). Hash navigation needs no rewrite. Plain static hosting can serve Demo Mode, the widget and Technical Evidence. Wallet balances require the Node function.

To serve the artifact offline, extract `artifacts/release/trade-credit-demo.zip` and run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. Open the [demo](http://127.0.0.1:4173) or [widget](http://127.0.0.1:4173/widget.html).
