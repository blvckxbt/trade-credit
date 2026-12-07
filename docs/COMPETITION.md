# Competition evidence

Trade Credit connects tokenized equity collateral with SOL perpetual trading. The original offline demo is preserved on `main` at `19dd479`. The current release adds deployment checks, a standalone SDK package, and local verification of atomic opening and rollback.

## Execution

| Check | Observed result |
| --- | --- |
| Atomic opening | A 762-byte v0 transaction with an activated local ALT committed in a single LiteSVM transaction. Kamino recorded 1 SPYx deposited and 10 USDC debt. Phoenix recorded one SOL base lot (0.01 SOL). The borrower’s wallet held no intermediate USDC after the transaction. |
| Cross-protocol rollback | Kamino deposit and borrow and Phoenix deposit and open ran before a later Phoenix withdrawal failed with `WithdrawDepositCooldownActive`. The rejected transaction preserved the byte hashes, owners and lamport balances of all 25 checked writable accounts. The local fee payer paid 5,000 lamports. |
| Atomic Close & Repay | Before cooldown Phoenix rejected withdrawal. After cooldown the 651-byte candidate with fixed partial repayment passed simulation. Repay-all from trade proceeds failed because available USDC was below the debt. The evaluated result depends on the fixture fill and available USDC. |
| Sequential settlement | A reduce-only close confirmed before withdrawal. The programs withdrew 9.988949 USDC and applied it to the loan. The remaining 0.011052 USDC kept collateral pledged. A separate synthetic wallet payment cleared the obligation and released 0.99999999 SPYx. |

[Kamino execution and before/after state](../artifacts/evidence/final/kamino-competition.json) · [Phoenix execution and before/after state](../artifacts/evidence/final/phoenix-competition.json) · [Program provenance](../artifacts/evidence/solana/programs.json)

Run the end-to-end competition proof after installing the isolated lab and downloading the public program binaries:

```sh
cd scripts/solana
npm ci
npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json
npm run joint -- ../../artifacts/evidence/final --execute-opening
```

The lab reads public mainnet accounts and runs deployed program code with synthetic collateral, market liquidity and local signers. Its mainnet transport allows ledger and account reads. The browser uses its own in-memory demo and a captured market snapshot. Cross-chain work stays in the [roadmap](CROSS_CHAIN.md).

## SDK and UI

`npm run pack:sdk` produces a dependency-free npm tarball. The pack step installs the archive in an unrelated temporary consumer and verifies quote, trade, settlement and the reconciliation guard with no dashboard, React or Solana SDK dependency. The public widget runs the demo adapter. A venue integrating actual funds would have to provide verified ownership, confirmed balances, onboarding and its own transaction transport.

[Build and SDK verification](../artifacts/evidence/final/build-and-sdk.txt) · [Local browser tests](../artifacts/evidence/final/browser-local.txt) · [Public browser tests](../artifacts/evidence/final/browser-public.txt) · [Release manifest](../artifacts/evidence/final/release-sha256.txt) · [Dependency audit](AUDIT.md)
