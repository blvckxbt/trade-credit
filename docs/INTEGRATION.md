# Integration evidence

## Current status

The independent Solana lab now executes a joint sequential Kamino + Phoenix workflow inside one LiteSVM instance. It uses publicly read Kamino state and deployed program code, a public Phoenix test fixture, and synthetic balances. The lab also simulates the opening across both programs with ALT. See [current evidence and reproduction commands](SOLANA_LAB.md). The web dashboard remains an offline demo.

## Original baseline

The following records the original offline MVP's source review and permissions decisions before the separate Solana lab was built.

| Item | Status | Reproduction / source | Observed result and limitation |
| --- | --- | --- | --- |
| SPYx identity | Documented | [Issuer product](https://assets.backed.fi/products/sp500-xstock), [Kamino asset](https://kamino.com/assets/spyx), [Kamino token pair](https://kamino.com/swap/USDC-SPYx) | SP500 xStock is issued on Solana. Kamino publishes mint `XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W`, Token-2022 and 8 decimals. The demo deliberately uses normalized fixture units. No on-chain mint or scaled UI multiplier was read. |
| Kamino market | Candidate | [Kamino lend listing](https://kamino.com/earn/lend?tab=lend), [DefiLlama SPYx lending pools](https://defillama.com/token/SPYX) | Kamino lists a USDC xStocks pool. Independent metadata lists SPYx / USDC under xStocks Market and SPYx / PYUSD under Sentora xStocks. Verify the USDC lending market/reserve accounts by mint before using either. The exact lending market address, slot, reserve caps, utilization, elevation group and oracle freshness remain unverified. |
| Kamino SDK | Source reviewed | [npm 14.0.1](https://www.npmjs.com/package/@kamino-finance/klend-sdk/v/14.0.1), [SDK source](https://github.com/Kamino-Finance/klend-sdk) | npm reports MIT and TypeScript declarations. Public examples show market load, reserve discovery, vanilla obligation lookup, current slot and deposit transaction construction. Runtime compatibility and full setup/lending/cleanup sequence remain unverified. |
| Phoenix SDK | Source reviewed | [npm 0.13.0](https://www.npmjs.com/package/@ellipsis-labs/rise/v/0.13.0), [Rise source](https://github.com/Ellipsis-Labs/rise-public) | Rise is the Phoenix perps SDK. Public examples use `SOL-PERP`, exchange metadata, instruction builders and distinct onboarding routes. Runtime compatibility, market metadata, permissions, isolated trader state and matching collateral mint remain unverified. |
| External builders | BLOCKED | No runtime protocol invocation | No authenticated request, wallet, RPC, or protocol binary was used. No SDK-built instruction or serialized transaction is demonstrated. |
| Separate/joint protocol execution | BLOCKED | Permission and compatible fixtures needed | No confirmation, fill, rollback, Compute Units, transaction sizing or ALT evidence. |
| Atomicity | Unproven | [Solana transaction structure](https://solana.com/developers/docs/core/transactions/transaction-structure) | Demo steps are sequential. A bounded order may have zero or partial fill. Even a future confirmed transaction needs separate fill and account reconciliation. |
| Simulated lifecycle | Runnable | `npm run example`, `npm test`, `npm run test:e2e` | Synthetic inputs cover credit, long/short, full/partial/no fill, confirmed repayment, residual debt and recovery. No signature or explorer link is produced. |

## Published package check

The exact npm tarballs were downloaded for static inspection with `npm pack @kamino-finance/klend-sdk@14.0.1 @ellipsis-labs/rise@0.13.0`. Both declare MIT. Kamino pins `@solana/kit` to `8.3.0`. Rise declares `^8.4.0` and Bun `>=1.4.4`, with default JavaScript and TypeScript declaration exports. Neither manifest declares a direct `@solana/web3.js` dependency. Do not assume the Kit types share a single dependency instance or signer identity. A future adapter should preserve account role, instruction bytes, signer and address types across version boundaries and verify bundler and wallet compatibility.

Kamino declarations include `buildDepositTxns`, `buildBorrowTxns`, `buildDepositAndBorrowTxns`, `buildRepayTxns` and `buildWithdrawTxns`. Rise declarations include `buildRegisterTrader`, `buildDepositIxs`, `buildWithdrawIxs` and `placeMarketOrder` with an IOC packet. The release includes localnet, account and instruction fixture JSON files. These are entrypoints and possible test inputs. Neither SDK was linked to the application or used to build, simulate or send instructions. Package observations are recorded in [sdk-packages.txt](../artifacts/evidence/sdk-packages.txt).

## Permission and modes

The Phoenix Terms distinguish its Interface and App from the underlying protocol. Section 2 restricts its services on grounds including location, residence and citizenship, and lists Russia and Belarus among restricted territories. Kamino applies its own eligibility and sanctions conditions to its services. The xStocks issuer restricts distribution and use under applicable law. The project owner's eligibility and any permission to use protocol services or local protocol fixtures remain unconfirmed. P0/P1 permission is **BLOCKED**. Public documentation review did not use RPC, trading APIs, private credentials, wallets or funds. [Phoenix Terms](https://www.phoenix.trade/terms-of-service) · [Kamino Terms](https://kamino.com/terms) · [xStocks Terms](https://xstocks.fi/documents/xstocks-terms-of-service.pdf)

| Mode | Runtime |
| --- | --- |
| DEMO | Enabled. Offline synthetic adapters, explicit approval and replayable event journal scoped to the current browser tab. |
| LOCAL INTEGRATION | Unavailable. Requires compatible snapshots and binaries, a funded local test wallet, authorized access and integration evidence. |
| LIVE READ ONLY | Unavailable. Requires eligibility and permitted public data access, freshness and account validation. |
| Mainnet writes | Unsupported. The SDK rejects scopes other than DEMO/offline and contains no wallet transport. |

## Next technical proof

Confirm the specific SPYx/USDC lending reserve addresses and Phoenix exchange collateral mint. Obtain a permitted isolated test setup for both protocols. Only then verify native instruction types and account metas, sample independent instructions, and capture actual v0 transaction bytes, compute, balances, debt and fills. Check bounded open and reduce-only close separately. Verify whether only part of opening can safely be batched. Build settlement from confirmed withdrawable USDC and session-attributable debt. 
