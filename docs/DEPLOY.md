# Static demo deployment

The static release is public on ChatGPT Sites. Both pages identify the trading workflow as demo and block outbound application connections. The browser build omits the lab, Solana SDKs, wallet signing and transaction transport. [Public demo](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/) · [Standalone widget](https://trade-credit-solana.blithe-melon-7722.chatgpt.site/widget) · [Seven public browser checks](../artifacts/evidence/final/browser-public.txt)

The app is a static React build. Run `npm ci`, `npm run build`, then `npm run demo`. Vite preview serves the generated `dist` directory at [local port 4173](http://127.0.0.1:4173). Links use hash routes, so direct navigation to `/#app` needs no server-side rewrite. The UI depends only on assets in `dist`. No keys or paid service are needed.

For a future release, run `npm run verify:release` after the build and deploy only `dist`. Run `TRADE_CREDIT_URL=https://your-demo-host npm run test:e2e` to check the deployed pages.

To serve the artifact offline, extract `artifacts/release/trade-credit-demo.zip` and run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. Open the [demo](http://127.0.0.1:4173) or [widget](http://127.0.0.1:4173/widget.html).
