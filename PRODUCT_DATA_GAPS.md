# Product Data Gaps Report (No Assumptions Made)

To further improve E-E-A-T, Google Shopping eligibility, and AI Search accuracy without inventing facts, the following verified data should be provided by the owner when available:

1. **Exact Active Ingredient Concentrations:**
   - Public pages list key ingredients (e.g., Alpha Arbutin, Licorice Extract, Vitamin C & E, Niacinamide B3, Salicylic Acid, Panthenol B5, Sesame Oil) without percentage concentrations. Exact percentages should only be published if confirmed on product labels.
2. **Official Product SKUs / Barcodes (GTIN / EAN):**
   - `js/seo.js` falls back to `slug` when `product.sku` is absent. Adding real GS1/EAN barcodes or internal SKUs to Supabase `products` enables richer `Product` schema (`gtin13`, `sku`).
3. **Egyptian Ministry of Health (MOH) / EDA Notification Numbers Per SKU:**
   - Currently only a general reference is noted in bot config (`COSMTOL25117171...` / cosmetic notification). Listing the exact notification number per product on `product.html` and `about.html` increases trust and AI citation accuracy.
4. **Google Analytics 4 (GA4) Measurement ID:**
   - `js/analytics-config.js` has `window.MONTANA_GA_ID = ''`. Provide `G-XXXXXXXXXX` to enable organic + AI-referral traffic measurement.
5. **Product-Specific Usage Contraindications & Patch Test Text:**
   - Confirmed label warnings for each of the 5 SKUs (e.g., external use only, avoid eye area, pregnancy/lactation physician consultation).
6. **Verified Customer Reviews in Supabase `reviews`:**
   - `AggregateRating` in `js/seo.js` is intentionally omitted unless `product.review_count > 0` in the database. Keep collecting real verified buyer reviews rather than static quotes.
