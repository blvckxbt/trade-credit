# Trade Credit SDK

The SDK entrypoint is [src/sdk/index.ts](../src/sdk/index.ts). Clone the repo, use Node 22.12+ or 24, and run `npm ci`. The library is source-only and private. TypeScript consumers can import it from the checkout. The public API in this 0.1 prototype may change before a package release.

```ts
import { createDemo } from './src/integrations/demo/index.ts'
import { usdc } from './src/sdk/index.ts'

const { sdk } = createDemo()
const quote = sdk.getCreditQuote({ side: 'long', leverage: 2, amount: 1_000n * usdc })
const opening = sdk.prepareTrade(quote)
await sdk.execute(opening, () => true)
const settlement = sdk.prepareCloseAndRepay()
const { ledger } = await sdk.execute(settlement, () => true)
console.log(ledger.repaid, ledger.debt, ledger.payout)
```

`npm run example` runs the [independent CLI consumer](../examples/dex-integration/demo.ts) with profit and loss assertions. A host should replace the sample confirmation function with explicit user approval.

| Method | Contract |
| --- | --- |
| `getCreditQuote` | Validates fresh fixture terms, supported size, leverage, account scope and price bounds. Amounts are `bigint` USDC base units. |
| `prepareTrade` | Creates the required sequential actions for opening or resuming an existing intent. Includes risk, approvals and recovery. |
| `prepareCloseAndRepay` | Prepares reduce-only close, available margin withdrawal and settlement using confirmed proceeds. |
| `getSessionStatus` | Reads the confirmed demo ledger and pending confirmation flag. |
| `reconcileSession` | Reads the outstanding demo confirmation before further action. |
| `prepareRecovery` | Prepares repayment with wallet funds or collateral release, subject to balance checks. |
| `execute` | Requires a confirmation callback and a current session revision. Returns confirmed, rejected, failed, unknown or partial. Invalid inputs and concurrent operations throw errors. |

`createTradeCredit` accepts typed `LendingAdapter`, `PerpsAdapter`, `TxEngine`, scoped wallet identity, optional clock and risk policy. The current capability is **DEMO / offline**. It has no signer interface or network transport and neither consumes nor produces signed transactions. An external adapter or redistribution requires its own license and permission review. See [integration evidence](INTEGRATION.md).


## Independent React consumer

The repo also exposes `CreditWidget` from `src/widget/CreditWidget.tsx`. Create a host-owned SDK session and pass it with `<CreditWidget sdk={sdk} />`. The independent page at `/widget.html` runs the full simulated lifecycle. Its mainnet data display uses captured public market metadata. The widget has no RPC credential or signer.

```tsx
import { useState } from 'react'
import { createDemo } from 'trade-credit-sdk/demo'
import { CreditWidget } from './trade-credit/src/widget/CreditWidget'

export function EmbeddedTradeCredit() {
  const [{ sdk }] = useState(createDemo)
  return <CreditWidget sdk={sdk} />
}
```

In this example, the React component is imported from a Trade Credit checkout alongside the host. Include its [stylesheet](../src/styles.css) in an isolated demo host or adapt the class names to your interface. The [standalone widget entry](../src/widget/entry.tsx) demonstrates the same integration and the browser suite verifies that its session stays independent. [Widget test](../tests/e2e/widget.spec.ts)

The SDK exports `nextSolanaAction` for lab workflows that have already reconciled balances and account ownership. The helper chooses the next safe sequential action using confirmed debt, session proceeds and observed position lots. It cannot broadcast transactions. The verified joint implementation calls it before repayment and collateral release. [Integration lab](SOLANA_LAB.md)


## Install without this repository

`npm run pack:sdk` makes `artifacts/release/trade-credit-sdk-0.1.0.tgz`. Install the tarball from another project, import the core from `trade-credit-sdk`, or import the optional fixtures from `trade-credit-sdk/demo`. The archive contains ESM and TypeScript declarations. The pack script verifies a separate empty consumer using the tarball with no dashboard imports or dependencies. The package is private and can be distributed as a file.

```sh
npm install ./trade-credit-sdk-0.1.0.tgz
```
