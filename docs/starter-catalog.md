# Starter catalog research

Researched 2026-11-02 for the optional sari-sari-store starter catalog in `apps/mobile/lib/catalog/starter.ts`. The file contains 74 stable product IDs across 15 app categories (coffee and powdered drinks are separate). Each category is populated.

This is a catalog of candidate product identities, not store inventory. Retailer listings establish that a product/variant/package is sold in the Philippine market; they do not imply that a particular shop carries it. An owner should add only items they actually stock and set their own selling unit, price, cost, and stock. Loose rice entries are configurable templates and are not prefilled stock. The Ice entry is the existing store-specific favorite, with its package/serving size left for the owner to configure.

## Research approach

- Checked publicly accessible Philippine retailer pages for product names, flavors, and package sizes. `sourceUrl` points to a product page where available, otherwise to the public retailer collection page that displays the listed product. The listing page is evidence of a market example, not a supply recommendation.
- Rice variety names and loose-rice retailing are supported by Philippine rice/product sources. For loose rice, package size remains store-defined and `baseUnit` is grams; the configured sale unit is kilograms.
- Clearly distinguish an individual sachet or bottle from a multipack. The Nescafé stick listing explicitly describes 48 sticks at 2 g each, and the Maggi listing explicitly describes 16 sachets at 8 g each. Entries for those listed packs use `saleUnit: "multipack"`; companion single sachet suggestions are explicitly labeled as an individual sachet derived from that listed pack. Dutchmill's 4-bottle saver packs are labeled as multipacks, with separate single-bottle suggestions clearly derived from the 4-pack listing. Sunsilk, Surf powder, and Downy single sachet suggestions call out their multipack listing context. Other multi-piece listings remain labeled as packs with their listed count.
- Barcodes are null because a listing's seller SKU is not proof of an EAN/UPC. Images are null because no explicit reusable license was verified. Retailer product photos are not copied or republished.
- No prices, availability, stock, or retailer descriptions are included in the catalog.

## Public sources checked

- [ShopMetro Lucky Me! Pancit Canton Original 60g](https://shopmetro.ph/product/lucky-me-pancit-canton-original-60g/) — product identity and 60 g size.
- [ShopMetro pantry selection](https://shopmetro.ph/lenten-pantry-essentials/) — additional instant noodle and canned pantry examples.
- [Shop Gaisano grocery](https://shopgaisano.com/collections/grocery) — grocery, canned food, grains, condiments, milk, personal-care, and seasoning examples.
- [Shop Gaisano grocery, page 2](https://shopgaisano.com/collections/grocery?page=2) — additional beverage, candy, and drink listings.
- [Shop Gaisano snacks](https://shopgaisano.com/collections/food-pantry-snacks) — biscuit and chip variants and package descriptions.
- [Shop Gaisano beverages](https://shopgaisano.com/collections/grocery-food-beverage-beverages) — coffee, powdered drink, and milk listings.
- [Shop Gaisano household and laundry](https://shopgaisano.com/collections/household-and-laundry) — dish-care and laundry product listings.
- [Shop Gaisano Sunsilk shampoo multipack](https://shopgaisano.com/products/sunsilk-shampoo-strong-long-11-1-sachets-15ml) — count and 15 ml sachet size.
- [Shop Gaisano Nescafé Classic sticks](https://shopgaisano.com/products/nescafe-classic-sticks-2gx48s-1) — 48 sachets at 2 g each; cataloged as one multipack.
- [Shop Gaisano Milo Active Go multipack](https://shopgaisano.com/products/milo-active-go-winner-14s-24g) — 24 g sachet size and multipack form.
- [Shop Gaisano Maggi Magic Sarap multipack](https://shopgaisano.com/products/maggi-magic-sarap-8gx16s-1) — 16 sachets at 8 g each; cataloged as one multipack plus a clearly labeled single sachet reference.
- [Shop Gaisano rice collection](https://shopgaisano.com/collections/all-products) and [Landers rice listings](https://www.landers.ph/food-cupboard/rice-grains-pasta-noodles/rice.html) — bagged rice varieties as market examples.
- [PhilFarm Harvester's rice products](https://www.philfarm.com/harvesters-rice-products/) — Sinandomeng and Dinorado as named rice products.
- [North Luzon Grain Dealer rice products](https://northernluzonrice.com/products/) — locally sold rice variety examples, including Dinorado and malagkit.

## Store-specific Ice source

The `store-ice` entry comes from project context in [Phase 1 progress](phase-1-progress.md), which records Ice as the existing ₱5 favorite and notes that the active initial catalog is Ice plus explicitly entered products. The price is not copied into the starter catalog. Ice packaging and measured unit are intentionally left to the store owner.

## Additional small-store coverage audit

The final selection includes soft drinks and water, actual single candies (not just cookies), single coffee and Milo sachets, and household candles. Multi-unit listings are deliberately separate from individual sale-unit references; the app does not automatically convert one inventory unit into another.

- [Magic Star soft drinks](https://www.magicstarsupermarket.com/collections/new-products/carbonated-soft-drinks?page=2), [Sprite Mismo](https://www.magicstarsupermarket.com/products/sprite-mismo-300ml), and [Primo Mart Coke Mismo](https://primomart.ph/products/4801981118502): sizes use the displayed product names, not URL slugs. 250/290/295/300 ml bottles are not treated as interchangeable.
- [DMC coffee distributor](https://dmc.com.ph/shop/category/coffee-44): single Kopiko Brown 27.5 g and Blanca 30 g sale units derived from explicit multipack counts.
- [ShopMetro Great Taste White](https://shopmetro.ph/product/great-taste-white-coffee-mix-30g/) and [water listing](https://shopmetro.ph/product-tag/best-buys/).
- [Filomerica candy catalog](https://take.app/filomericastore/c/cmv0ryw8f000106nrt5rwbqb2): Maxx and SnowBear singles derived from explicit 50-piece packs, plus Mentos Mint and Cloud 9. Unverified individual candy weights remain unspecified.
- [ShopMetro household candles](https://shopmetro.ph/product/glow-white-candle-22-2s/): No.22 white candles, 2-piece pack.

No catalog item is a manufacturer endorsement or a confirmed local assortment. Public package listings should be checked against the actual wrapper when activating an item. Source seller IDs are not stored as barcodes.

## Application integration and validation

Browse in Sell → Stock → Browse starter catalog. Search names or brands, filter a category, then choose an item and supply your own selling price, optional cost, and initial stock. Quantity and price start blank; manual entry remains available. Whole packs and individual sachets are different reference entries; no automatic carton-to-piece stock conversion is implied. A catalog ID may activate only once; exact existing manual name/base-unit matches are shown as already stocked instead of merged silently. [CSV review copy](starter-catalog.csv) contains the same 74 candidates.

Migration `0004_retail_catalog_and_counted_ice` adds reference tables, a nullable unique catalog link on actual inventory, human sale units, immutable sale-unit snapshots, and an Ice count-confirmation flag. Existing products, sales, prices, debts and stock movements remain. Existing tracked Ice counts survive; previously untracked Ice requires a physical count before sale. Ice uses physical counts, never a delivered quantity; normal merchandise retains receiving and correction controls.

Customer Utang profiles use the complete chronological receivable ledger. Purchase lines show their historical name, quantity, sale unit, unit price, subtotal, date, transaction total and amount paid at purchase. Repayments show the remaining customer balance immediately afterward. Unpaid/partially paid/paid describes the customer account. General repayments are not assigned to a specific invoice. Opening debts stay clearly labeled without invented product details. Full history is reachable in batches; line snapshots are fetched in one query.

Automated checks passed: migration of fresh and populated SQLite databases; known/unknown Ice count preservation and sale deduction; multiple credit purchases; partial/full repayment and account status; historical price/unit preservation; repayment failure rollback; idempotent catalog seeding; no inventory from seeding; category/brand search, pagination and duplicate activation prevention. TypeScript and lint pass.

The fresh bundle launched on the iPhone 18 Pro / iOS 27.2 simulator and applied all five migrations. A read-only check retained the existing two sales, two customers and tracked Ice quantity 17. Catalog reference tables remained empty before browse. Further UI taps were blocked by the computer-control tool returning `noWindowsAvailable`; the earlier agent had viewed an outdated bundle. Count/catalog/Utang tap-through on the final bundle is therefore not claimed as complete. No physical Android test was performed.
