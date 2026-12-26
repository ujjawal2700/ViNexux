# Seasonal themes

A seasonal theme dresses the whole storefront for a festival, in light and dark mode. Admin pages never change. Open **Admin → CMS → Seasonal Themes** (`/admin/cms/themes`).

## Using it

1. **Gallery**: shows what is on the store now, the eight festival designs and your saved themes. Pick a design, or **Create your own**.
2. **Editor**: every change shows in the private preview beside it. **Save draft** keeps it private. **Apply to store** shows it to customers.
3. **Turn off** returns the normal store look.

| Tab | What it does |
| --- | --- |
| Design | Festival, four colours, fonts, category bar, card corners. Shades are adjusted so text stays readable. The full-colour category bar uses the exact main colour; its text and icons switch to white or dark automatically. |
| Background | The picture behind the products: upload, tile or full width, strength, size. |
| Bottom line | The strip standing on the footer: upload, repeat or one wide picture, height. |
| Decorations | Stickers, emoji, pictures and Lottie animations placed anywhere by dragging. |
| Big moment | A short animation across the store: Santa, fireworks, gulal, lanterns, kites, flypast, rakhi, or your own upload. |
| Movement | Light continuous movement such as sparks or petals. It replaces the usual snowfall while the theme is live. |
| Schedule | Start and end in India time, priority, and earlier versions. |

There is no top line in a seasonal theme. The separate **Top Line** section of the admin panel is unchanged.

### Decorations

- Drag a tile onto the preview or tap it. Files can be dropped straight from the computer onto the preview.
- Drag to move, use the square handle to resize and the round handle to turn. Arrow keys nudge, Delete removes, Ctrl/Cmd+Z undoes. The same settings are available as sliders.
- A position belongs to a section of the page (header, banners, brands, trending, new arrivals, all products, footer), as a percentage, so it lands in the same place on every screen. **Stays on screen** fixes it to the window instead.
- Phones use the same position at 55% size. Dragging in the Mobile preview sets a separate phone position.
- A section with no content is not on the page, so decorations inside it do not show either.
- Up to 24 per theme. Customers can always tap what is behind a decoration.

### Big moment

Plays once a visit, on every home visit, or every three minutes. It never plays in the cart, checkout, account or sign-in pages, in a hidden tab, or for customers who prefer less motion.

## Schedules

Start is inclusive and end is exclusive. If schedules overlap, the higher priority wins, then the later start. A manual choice (Apply or Turn off) stays until the next scheduled start. A theme applied by hand before its schedule still ends with that schedule. **Save schedule** publishes the design with its dates.

## Data and files

- `shared/seasonalThemes.js`: presets, limits, normalising, schedule resolution and the colour palette, used by both frontend and backend.
- `frontend/scripts/season-artwork.mjs` draws every bundled picture into `frontend/public/season/`. Edit the script and run `node frontend/scripts/season-artwork.mjs`; do not edit the SVG files.
- Pictures: PNG, JPG, WebP or SVG up to 5 MB, through `POST /api/admin/cms/themes/:id/assets/{background|footer|item}`.
- Lottie: `.json` or `.lottie` up to 2 MB, cleaned of code and remote files, through `POST /api/admin/cms/themes/animations`. They share the Top Line animation store.
- Files used by any draft, live version or one of the last ten versions are kept. Unused files are cleaned up after a day.
- Saves use revisions and return HTTP 409 when another session changed the theme.
- With the `development` storage provider, pictures are kept in `backend/var/theme-assets/`; keep that folder on persistent storage.

Themes saved before this version have an older format. They are kept, but do not show on the store until opened and applied again. They then take the new look and keep only their own background and bottom pictures.

## Deployment

Deploy frontend, backend and `shared/` together. No environment variables or migration are needed. Open storefronts pick up a change when the tab is focused, within five minutes, or at the next scheduled start or end.

## Tests

- `npm run test:unit -- seasonalThemes`
- `npm run test:api -- seasonalThemes`
- `node backend/tests/runAll.js topLineAnimation.test.js themeDraftDeletion.test.js` (local MongoDB on port 27019)
- `npx playwright test tests/e2e/seasonalThemes.spec.js --workers=2`
