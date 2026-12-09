# Product Data Gaps Report (No Assumptions Made)

To further improve E-E-A-T, Google Shopping eligibility, and AI Search accuracy without inventing facts, the following verified data should be confirmed or provided by the business owner:

1. **Official Contact Email Address (Confirmation Required):**
   - `contact.html` currently displays `mailto:info@montana.com`, while the website domain is `montana.com.eg`. Confirm whether `info@montana.com` is the active inbox or provide the exact `@montana.com.eg` address to update.
2. **Exact Active Ingredient Concentrations:**
   - Public pages list key ingredients (Alpha Arbutin, Licorice Extract, Vitamin C & E, Niacinamide B3, Salicylic Acid, Panthenol B5, Sesame Oil) without percentage concentrations. Exact percentages should only be published if confirmed on product labels.
3. **Official Product SKUs / Barcodes (GTIN / EAN):**
   - `js/seo.js` and `scripts/prerender-pages.mjs` fall back to `slug` when `product.sku` is absent. Adding real GS1/EAN barcodes or internal SKUs to Supabase `products` enables richer `Product` schema (`gtin13`, `sku`).
4. **Egyptian Ministry of Health (MOH) / EDA Notification Numbers Per SKU:**
   - Listing the exact notification number per product on `product.html` and `about.html` increases trust and AI citation accuracy once verified from official paperwork.
5. **Verified Customer Reviews in Supabase `reviews`:**
   - Unverified static rating (`4.5 / 312`) was removed from both the visible product header and `AggregateRating` JSON-LD. Real customer reviews submitted via `#reviewForm` into Supabase `reviews` will automatically re-enable verified ratings and `AggregateRating` schema.

*(Note: Google Analytics 4 Measurement ID `G-789RKX3R49` and the official `3–4 days` delivery timeframe have been confirmed and deployed live.)*
