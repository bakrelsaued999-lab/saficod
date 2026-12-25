# SafiCOD (صافي كود)

**COD Profit Leak Calculator, Risk Scoring Queue & Bilingual WhatsApp Confirmation OS** for Egypt, Saudi Arabia, UAE, and global e-commerce stores (Shopify, Salla, Zid, WooCommerce).

## What's Inside

- `index.html` — Semantic, SEO-ready, bilingual RTL/LTR application shell
- `css/styles.css` — Editorial light-mode design system with full CSS logical properties (seamless Arabic/English mirroring) and print-ready PDF styles
- `js/engine.js` — Pure, zero-dependency calculation engine (`calculateUnitEconomics`, `simulateRecovery`, `normalizePhone`, `scoreOrder`, `parseCsv`, `toCsv` with formula-injection neutralization)
- `js/data.js` — Published Dec 2026 regional presets (EG/SA/AE/US), 4-dialect WhatsApp templates (`EG`, `GCC`, `MSA`, `EN`), bilingual i18n dictionary, and editable sample orders
- `js/app.js` — Reactive UI controller with `localStorage` persistence, SVG sensitivity chart, safe DOM rendering, CSV import/export, and one-click `wa.me` links
- `tests/engine.test.mjs` — Automated Node.js unit tests (`node --test`)
- `scripts/bundle.mjs` — Zero-dependency script to generate a single-file standalone HTML build
- `MARKET_RESEARCH.md` — Verified Dec 2026 SaaS & MENA COD research
- `LAUNCH_KIT.md` — Ready-to-post Arabic/English organic launch posts, outreach sequence, video script, and SEO keywords
- `REALISTIC_REVENUE_PLAN.md` — Honest path from $0 → $1K → $10K → $83.3K MRR

## Run Locally

Zero npm dependencies required!

```bash
# Run unit tests
node --test tests/engine.test.mjs

# Serve locally
python3 -m http.server 8080
# Open http://localhost:8080

# Build single-file standalone HTML
node scripts/bundle.mjs
```

## Deploy Free in 60 Seconds

- **Cloudflare Pages / Netlify / Vercel:** Drag and drop the `saficod/` folder (or connect your Git repo with no build step needed).

## Going From MVP to Live Paid SaaS

The current app runs 100% client-side with `localStorage` persistence so it is immediately usable and private with zero server cost. To accept real payments and automate orders:

1. **Database & Auth:** Add Supabase/PostgreSQL to store user accounts, multi-store profiles, order logs, and shared blacklists.
2. **Store Integrations:** Connect Shopify (`orders/create` webhook), Salla/Zid App OAuth, or WooCommerce REST webhooks to push new orders straight into the risk queue.
3. **Automated WhatsApp:** Connect Meta WhatsApp Cloud API using approved utility templates (keep the `wa.me` fallback for merchants without Meta Business verification).
4. **Live Billing:** Wire Stripe, Paddle, Lemon Squeezy, or Paymob subscriptions for the `$29/mo` Growth and `$79/mo` Scale tiers.
