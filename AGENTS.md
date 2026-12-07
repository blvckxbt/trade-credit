# Trade Credit

- Follow P0–P8 in [docs/PLAN.md](docs/PLAN.md). Record observed results, limitations and commands in [docs/PROGRESS.md](docs/PROGRESS.md).
- Keep DEMO, LOCAL INTEGRATION and LIVE READ ONLY explicit. Demo uses synthetic fixtures. Use protocol services only with confirmed permission. Never send mainnet transactions, use real funds or collect secrets.
- Use bigint base units. Scope debt, margin and payouts to the session. Reconcile confirmed steps before retrying. Release collateral only after full repayment.
- Verify and commit small local changes where possible. Publishing, pushing and submitting require user authorization.
