# Dependency audit

The original isolated lab audit listed 14 affected packages. These are package-level findings, with inherited findings propagated by npm. Updating three underlying packages reduced that count to eight. The browser package audit reports zero findings.

| Original affected package | Disposition |
| --- | --- |
| `toml` | Updated to 5.0.1. The six parser advisories no longer report. |
| `uuid` | Pinned to 11.1.1 under Jayson for the bounds-check advisory. |
| `stream-json` | Pinned to 3.9.0 under Jayson for its parsing advisories. |
| `jayson` | Transitive findings cleared after the two targeted overrides. |
| `@solana/web3.js` | The inherited Jayson finding cleared. The lab retains the compatible 1.x version. |
| `@coral-xyz/anchor` | The inherited TOML and Solana client findings cleared. |
| `bigint-buffer` | High direct advisory with no patched version in the advisory record. |
| `@solana/buffer-layout-utils` | Inherits `bigint-buffer`. |
| `@solana/spl-token` | Inherits the buffer layout finding. |
| `@solana/spl-stake-pool` | Inherits the SPL Token finding. |
| `@raydium-io/raydium-sdk-v2` | Inherits the SPL Token finding. |
| `@kamino-finance/kliquidity-sdk` | Inherits the Raydium finding. |
| `@kamino-finance/farms-sdk` | Inherits the Kamino Liquidity SDK finding. |
| `@kamino-finance/klend-sdk` | Inherits the remaining findings through Farms, Liquidity and SPL Stake Pool. |

The eight remaining lab findings share the `bigint-buffer` advisory. The isolated package pins the official Kamino version used in the proof. Keep the laboratory local, without a public server or real wallet credentials. The final execution ran again after the overrides. [Original lab audit](../artifacts/evidence/solana/npm-audit-all.json) · [Updated lab audit](../artifacts/evidence/final/audit-lab.json) · [bigint-buffer advisory](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg)

## Browser release boundary

Vite checks the real bundled modules and accepts only React, React DOM, Scheduler and Lucide from npm. It rejects imports from the Solana lab and other packages. The static release verifier accepts only the two HTML entrypoints plus hashed JS/CSS assets, scans those files for key patterns, RPC endpoints and wallet methods, and records the SHA-256 of every file. Production HTML on both entrypoints sets `connect-src 'none'`. Browser tests exercise the main UI and widget and verify that the policy blocks network access. The widget includes only a small public market snapshot.

[Production npm audit](../artifacts/evidence/final/audit-production.json) · [Browser tests](../artifacts/evidence/final/browser-local.txt) · [Exact release files](../artifacts/evidence/final/release-sha256.txt)
