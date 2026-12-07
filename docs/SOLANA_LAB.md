# Solana integration lab

For the executed atomic opening, cross-protocol rollback, settlement evaluation and updated audit, see the [competition evidence](COMPETITION.md).

The app and the independently embedded React widget keep their demo controls and synthetic balances. A separate Node package prepares real instructions with the official Kamino Lend and Phoenix Rise SDKs, reads mainnet through Solana RPC and executes locally in LiteSVM. No RPC method can simulate, sign or broadcast a mainnet transaction through this package. The RPC transport permits account reads and ledger metadata only. Local transactions use a generated test signer or documented public fixture signers.

## Reproduce

Use Node 22.23.5. The root `npm ci` is unchanged. Install the lab separately. The public Solana RPC is the default. To use an authorized RPC, set `TRADE_CREDIT_READ_RPC` to its HTTPS URL in your environment. Keep the key outside the repo. Scripts record the hostname and redact credential values from transport errors.

```sh
cd scripts/solana
npm ci
npm run typecheck
npm run market -- ../../artifacts/evidence/solana/market-recheck.json
npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json
npm run prove -- ../../artifacts/evidence/solana
npm run joint -- ../../artifacts/evidence/solana
npm run atomic -- ../../artifacts/evidence/solana/atomic-probe.json
```

`binaries` reads the upgradeable program accounts and ProgramData for Kamino, Phoenix and Ember from Solana, validates the loader owner and ELF header, and saves raw bytes in ignored `.program-cache/`. The manifests record deployment slots and SHA-256. In LiteSVM, Kamino also loads dependent program accounts as needed. This is a selective fork using individually observed RPC account batches. A full replica of mainnet, production venue onboarding, a browser wallet adapter and mainnet transaction execution remain outside the lab.

## Evidence

| Check | Result | File |
| --- | --- | --- |
| Real markets | Kamino xStocks Market contains SPYx and USDC. Observed 73% max LTV, 75% liquidation LTV and approximately 6.08% borrow APR. The independent market snapshot records slots, mint owners, oracle price, rates, debt limits, Phoenix orderbook parameters, risk tiers and funding accumulator. The on-chain Phoenix SOL symbol is `SOL`. | [Helius snapshot](../artifacts/evidence/solana/helius-markets.json) |
| Collateral compatibility | The USDC reserve and Ember input use the same Solana USDC mint. Phoenix's canonical margin mint is PhUSD. Rise creates the token accounts as needed, routes USDC through Ember and then deposits Phoenix margin. | [Unsigned instructions](../artifacts/evidence/solana/atomic-probe.json) |
| Kamino standalone | Cloned read-only states and deployed program code. Deposit raw SPYx, borrow 10 USDC, repay with explicit synthetic funds and release collateral. The released amount can round down by one SPYx base unit. | [Kamino logs and state](../artifacts/evidence/solana/kamino-litesvm.json) |
| Phoenix standalone | Official Rise setup against deployed Phoenix and Ember code. Deposited margin, opened a bounded SOL IOC, closed reduce-only, and withdrew the confirmed session delta after the local deposit cooldown. Intentional local error after the order preserved position and token state. | [Phoenix logs and state](../artifacts/evidence/solana/phoenix-litesvm.json) |
| Joint sequential execution | One LiteSVM instance, one scope and one synthetic USDC mint at the canonical address. Confirmed Kamino proceeds enter Phoenix and confirmed Phoenix proceeds repay the Kamino debt. The lab records residual debt and requires an explicit synthetic wallet top-up before collateral release. | [Joint Kamino trace](../artifacts/evidence/solana/kamino-joint.json) · [Joint Phoenix trace](../artifacts/evidence/solana/phoenix-joint.json) |
| Cross-program transaction | Unsigned SDK messages derived from current mainnet addresses exceed the 1,232-byte packet without ALT. The proof records both the full and staged sizes and an in-memory ALT sizing estimate. The full and staged messages were 1,875 and 1,567 bytes. A real lookup table created and activated in LiteSVM reduced the full opening to 762 bytes. The local simulation used 359,911 CU and projected a 10 USDC debt and one SOL base lot. The sequential workflow was executed separately in the same VM. | [Size probe](../artifacts/evidence/solana/atomic-probe.json) · [Local ALT trace](../artifacts/evidence/solana/kamino-joint.json) |
| Independent SDK and widget | `npm run example` reproduces both original demo outcomes. The widget at `/widget.html` completed open, close/repay and release in Playwright and preserved a separate session from the dashboard. The mainnet snapshot is a separate, dated panel. | [Verification](../artifacts/evidence/solana/verification.txt) |

The joint fork mirrors Kamino's lending market, reserves, oracle accounts and deployed programs. Its Phoenix exchange is established locally from Rise's fixture at the same slot and time. The fixture initializes its own test USDC mint at the public address so Kamino and Ember can move the same local tokens. The trader starts with zero USDC and Phoenix collateral. The successful joint execution borrowed 10 USDC, opened and closed 0.01 SOL, withdrew 9.988949 USDC and applied all of it to the loan. The SDK read an outstanding 0.011052 USDC, and a synthetic wallet top-up of 0.011053 USDC allowed the final repayment. The obligation ended with zero debt and zero deposited collateral. The wallet received 0.99999999 SPYx from the initial 1.00000000 raw-unit-equivalent pledge. The USDC-to-margin wrapping, matching, margin updates, repayment and collateral release are executed by their programs. The test genesis, maker liquidity and residual wallet top-up are synthetic. Public account state, fixture state and on-chain execution evidence are distinct.

## Toolchain and permissions

The isolated lab uses Kamino Lend 14.0.1, Rise 0.13.0 and LiteSVM 1.6.3. Kamino transitively imports an undeclared Orca client, so the lab pins Orca 2.0.0 alongside its older Kit peer constraint. The browser package retains its original dependency lock. The app audit returned zero findings. The lab audit returned 14 findings in its larger SDK tree, including transitive high-severity advisories. Keep it as a local development tool without wallet credentials or a public endpoint. [App audit](../artifacts/evidence/solana/npm-audit-runtime.json) · [Lab audit](../artifacts/evidence/solana/npm-audit-all.json)

No Phoenix or Kamino hosted trading API, invitation, mainnet signer, or paid balance was used. The production wallet permission and onboarding process would be a separate verification. The supplied Helius RPC handled the account reads used for the proof. [Solana RPC](https://solana.com/developers/docs/rpc) · [Kamino SDK](https://github.com/Kamino-Finance/klend-sdk) · [Phoenix Rise SDK](https://github.com/Ellipsis-Labs/rise-public) · [LiteSVM](https://github.com/LiteSVM/litesvm)

Cross-chain ingress stays in the [roadmap](CROSS_CHAIN.md).
