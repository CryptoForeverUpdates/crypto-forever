# Crypto Forever

> **Your Crypto World. One Destination.**

A modern, responsive cryptocurrency dashboard featuring a free public **Market** tracker and a Demo-Mode **Events & News** member briefing center.

## Features

### 1. Market (Public & Free)
- Fetches live cryptocurrency market data from public APIs (CoinGecko primary, CoinPaprika fallback).
- Displays coin name, symbol, live USD price, 24-hour percentage change, market cap, and 7-day trend sparkline.
- Dedicated **Top Gainers** and **Top Losers** spotlight cards.
- Real-time search by coin name or symbol, filter tabs (`All Coins`, `Top Gainers`, `Top Losers`), sortable columns, and detailed coin inspection modal.

### 2. Events & News (Demo Mode Access Control)
- **Non-Premium Visitors (`Visitor (Free)`)**: All posts, headlines, previews, and post images are completely hidden. Only the Demo Mode access gate is displayed.
- **Premium Demo Members (`Premium (Demo)`)**: Read-only access to all admin-published briefings, cover images, and verified external links.
- **Admin (`Admin (Demo)`)**: Create, edit, publish/unpublish, and delete posts, including custom cover images (URL or local image upload) and external resource links.
- **No payments, no wallet connections, no crypto transactions, no public submissions, and no comments.**

## Running Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```
