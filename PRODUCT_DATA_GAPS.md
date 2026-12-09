# Product Data Gaps Report (No Assumptions Made)

To further improve E-E-A-T, Google Shopping eligibility, and AI Search accuracy without inventing facts, the following verified data should be confirmed or provided by the business owner:

1. **Google Analytics 4 (GA4) Measurement ID (Action Required):**
   - `js/analytics-config.js` currently has `window.MONTANA_GA_ID = window.MONTANA_GA_ID || '';` (safely disabled; zero GA4 calls fire). Provide the actual `G-XXXXXXXXXX` Measurement ID to enable organic and AI-referral traffic measurement.
2. **Official Contact Email Address (Confirmation Required):**
   - `contact.html` currently displays `mailto:info@montana.com`, while the website domain is `montana.com.eg`. Confirm whether `info@montana.com` is the active inbox or provide the exact `@montana.com.eg` address to update.
3. **Exact Active Ingredient Concentrations:**
   - Public pages list key ingredients (Alpha Arbutin, Licorice Extract, Vitamin C & E, Niacinamide B3, Salicylic Acid, Panthenol B5, Sesame Oil) without percentage concentrations. Exact percentages should only be published if confirmed on product labels.
4. **Official Product SKUs / Barcodes (GTIN / EAN):**
   - `js/seo.js` and `scripts/prerender-pages.mjs` fall back to `slug` when `product.sku` is absent. Adding real GS1/EAN barcodes or internal SKUs to Supabase `products` enables richer `Product` schema (`gtin13`, `sku`).
5. **Egyptian Ministry of Health (MOH) / EDA Notification Numbers Per SKU:**
   - Listing the exact notification number per product on `product.html` and `about.html` increases trust and AI citation accuracy once verified from official paperwork.
6. **Verified Customer Reviews in Supabase `reviews`:**
   - Unverified static rating (`4.5 / 312`) was removed from both the visible product header and `AggregateRating` JSON-LD. Real customer reviews submitted via `#reviewForm` into Supabase `reviews` will automatically re-enable verified ratings and `AggregateRating` schema.
