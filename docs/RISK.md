# Risk model

The offline fixture starts with 10 SPYx at $500 per unit, illustrative lending APR of 8%, a 20% internal borrowing target, and a 25% hard cap on new borrowing. Initial demo loan limits also consider available liquidity and protocol headroom. It includes a modeled 60% collateral liquidation threshold and 5% perp maintenance margin. These values are synthetic. Origination, trade, network fees and funding are zero in the shipped fixture. The $5 accrued interest for $1,000 is a fixed 0.5% scenario assumption, independent of the displayed APR.

The two legs have separate liquidation conditions. The stock shock fixture models a drop from $500 to $50 per SPYx and applies the synthetic sale proceeds to the loan separately from perp margin. The perp stress fixture models exhausted margin. These are illustrative outcomes. A perp liquidation does not clear loan debt. A stock price drop or weekend gap can trigger collateral liquidation. Live implementation must account for oracle staleness, market/basis divergence, liquidity, slippage, variable interest and funding, token multipliers, and the risk of each protocol. This prototype is unaudited.

- A confirmed close uses reduce-only intent. A partial close pauses settlement. A no-fill order can leave the entire borrowed balance available to withdraw while the loan stays active.
- Repayment uses the smaller of confirmed, session-attributable USDC and outstanding debt. Releasing collateral requires zero remaining debt, position and margin.
- New openings require fresh terms and exclusive lending/margin accounts. An unresolved confirmation blocks replay. A rejected or failed action keeps preceding confirmed steps.
- The demo saves synthetic events in browser session storage for reload. Local storage is unsuitable for live position truth. A real adapter will need to re-read chain accounts and verify source, intent and ownership.
