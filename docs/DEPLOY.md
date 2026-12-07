# Static demo handoff

The app is a static React build. Run `npm ci`, `npm run build`, then `npm run demo`. Vite preview serves the generated `dist` directory at [local port 4173](http://127.0.0.1:4173). Links use hash routes, so direct navigation to `/#app` needs no server-side rewrite. The UI depends only on assets in `dist`. No keys or paid service are needed.

With publication authorized, deploy the contents of `dist` to an HTTPS static host. For Netlify, Vercel or Cloudflare Pages, use build command `npm run build`, output directory `dist` and Node 22. Check a fresh browser session, mobile, desktop, hash links, refresh and both settlement paths on the resulting URL. Ship the built directory only.

To serve the artifact offline, extract `artifacts/trade-credit-demo.zip` and run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. Open the URL in a browser. Root asset requests are served by the local HTTP server.
