# Storefront top line

A plain bar at the very top of the store with one line of text. It uses the store's own background, text and border colours, so it follows dark mode and seasonal themes. It scrolls away with the page; the main header and category navigation stay sticky.

## What it shows

1. The admin's message, when **Admin → Top Line → Use custom top-line text** is on.
2. Otherwise `Welcome <name>` for signed-in customers and installers, and `Welcome <firm> - <name>` for dealers.
3. Otherwise `Welcome to <website name>` for visitors who are not signed in.

The bar stays empty until settings and the sign-in check have loaded, so one welcome never flashes into another. `topLineFor` in `shared/topLine.js` holds this rule; the admin preview uses the same component and rule as the store.

## Style

Admins choose the typeface, size (14-32px), bold, italic, underline, capital letters, letter spacing, colour and strength. Typefaces are bundled through `@fontsource` and listed in `TOP_LINE_FONT_GROUPS`; browsers download only the one in use. Characters missing from a typeface (such as ₹) use a system font. The Hindi typefaces include Devanagari. A chosen colour is darkened or lightened only as far as needed for 4.5:1 contrast on the light and dark bars.

Text is centred or scrolls sideways at three speeds. Text wider than the screen always scrolls. Hover or keyboard focus pauses it; with reduced motion the full text wraps and stays still. Messages are rendered as plain text, never as HTML.

Settings saved by the earlier dot-grid version still load: `topLineSettings` drops its dot, motion and artwork fields and replaces its tiny sizes with the normal one.

## Animation line

Upload up to six Lottie files (`.json` or `.lottie`, under 2 MB each) to play them in a slim line (24, 32 or 40px) beneath the top line. They can repeat across the line, sit in the center or travel in either direction, at three speeds. The line works with or without a message, is hidden when switched off or empty, pauses offscreen, and shows a still frame for reduced-motion users. Empty margins are cropped automatically.

Files are converted in the browser and sanitized on the server: expressions, remote fonts and remote images are never stored or run. The JSON is kept in the `TopLineAnimation` MongoDB collection under its content hash and served from `/api/content/top-line-animations/:id` with permanent caching; website settings hold only the ids. Uploads that are not in use are removed a day later, at the next upload. The canvas renderer does not support SVG-only effects such as blur.

Deployment: run `npm ci` in `frontend` for the new dependencies, and deploy the backend before the frontend.
