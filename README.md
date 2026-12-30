# snarMarkets

An independent stock-market research, analytics and investment-simulation project focused on Indian equities.

## Website

- Main workspace: https://narsimhavenky05.github.io/snarMarkets/
- Original lesson: https://narsimhavenky05.github.io/snarMarkets/learning/01-stock-card/

## Implemented

- Responsive dashboard with sample indices, market breadth, sector performance and heatmap
- Searchable stock universe and multi-criteria stock screener
- Synthetic line and OHLC/candlestick chart with four illustrative ranges
- Device-local watchlist, manual portfolio valuation and price threshold alerts
- Quote snapshot CSV import and provenance-aware CSV exports
- Investment-return and SIP projection calculators
- Dark/light theme, accessible controls, and learning resources with official links

## Data and security

All built-in quotes and historical series are synthetic examples, not exchange data. Imported quotes are supplied by users and are not independently verified; unmatched symbols remain sample data. Synthetic histories are hidden for imported symbols. Index examples remain synthetic. Alerts evaluate current loaded quotes only, not background feeds. No real orders, authentication, live news, market-data APIs, or brokerage services are implemented.

CSV import accepts up to 100 KB with the header `symbol,price,previous,volume`. Exported quote CSVs additionally include `quote_source`; remove that column before importing a new snapshot. Only known symbols and validated finite prices/volumes are accepted.

No paid APIs, third-party JavaScript dependencies, tracking, or server-side secrets. Both pages have strict CSP and integrity-checked assets. See [SECURITY.md](SECURITY.md) for the audit procedure, reporting policy, and remaining hosting limitations. After editing JS or CSS, run `python3 scripts/security_audit.py --refresh-integrity` before committing. Local browser storage is not encrypted and is not synchronized across devices. No financial advice or guaranteed returns are provided.

## Development

Serve the repository root using a local static server:

```sh
python -m http.server 8000
# Open http://localhost:8000/
python3 scripts/security_audit.py
node --test tests/*.test.cjs
```

GitHub Pages should publish from the main branch, / (root). The original learning folder is preserved.

## Future phases

- Licensed real-time and historical market data
- Company financial statements and verified market news
- Market-data ingestion backend and persistent storage
- Authentication and secure per-user data
- Paper trading with transaction ledger and validated historical backtesting
- Risk analytics and notification delivery
- Automated deployment and production-level testing

## Engineering principles

Modular architecture, zero paid API dependency for this static release, security by design, automated testing and documentation-driven development.
