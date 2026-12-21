Scheme & Offers

Admins manage campaigns under Marketing → Scheme & Offers (`/admin/offers`). Each campaign has a poster, name, terms, optional start/end times, qualification method, eligible products and a reward. Save unpublished to keep a draft; unpublish to pause it. Deleting or pausing a campaign removes pending rewards without altering previously submitted enquiries. Existing campaigns remain quantity-based without migration.

Qualification methods:
- Purchase quantity: combine eligible paid quantities and variants in the same order.
- Cart value: combine the eligible selected paid products at the buyer's current checkout prices in the same order, for example ₹50,000. Uses current customer discounts, dealer/custom prices and installer prices, including variant prices. Shipping and free rewards are excluded. Amounts use currency precision; repeat rewards use complete threshold multiples. No spend carries between orders.

Eligibility modes:
- Any product: all active, directly purchasable products in the selected cart.
- Selected brand: the entire brand, optionally restricted to categories; future matching products qualify automatically.
- Chosen products within a brand: select a brand, then search only that brand's products. Both membership in the brand and explicit selection are required; other products from that brand do not count.
- Specific products: explicitly select products across any brands.

Quantity offers exclude their reward product from qualification. Value schemes count paid copies of a normally purchasable reward product, while excluding free copies. Each campaign grants one reward bundle per order unless “Repeat reward” is enabled. Multiple campaigns can apply; reward inventory is allocated to older campaigns first when stock is insufficient. Product and variant stock, aggregate purchase limits and inactive/reward-only products remain enforced.

Create gifts as regular catalog products. Enable “Offer reward only” on the product profile to hide it from public listings and prevent direct cart additions or enquiries. Keep this off for products also sold separately. Product purchase limits continue to apply to paid products; configure suitable limits for bulk schemes.

The storefront Scheme & Offers button opens active campaign posters. Selecting a poster opens its eligible products and quantity or value threshold. Cart rewards appear in a separate, non-editable Free rewards section; paid and free copies remain distinct. Only selected cart items qualify. Quantity previews work for guests too; value previews require sign-in so the server can calculate current account prices. Preview input accepts only product IDs, variant IDs and quantities; client prices and totals cannot unlock rewards.

The server recalculates rewards from live campaigns, prices and stock when an enquiry or WhatsApp order is submitted. Reducing eligible quantities/value, deselecting qualifying products, price changes, campaign expiry/pausing or insufficient gift stock removes pending rewards. Cart previews reserve no stock.

Enquiries retain gift name, quantity, campaign reference and zero price as historical snapshots. Completing the order deducts reward stock alongside paid stock using the existing transaction. When paid and free copies of the same product move to POS billing, they combine into one inventory line with a proportional discount preserving the paid total and total quantity.
