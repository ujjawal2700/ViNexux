# Storefront dot grid top line

Open **Admin → Top Line** to enable and write the announcement. Settings are grouped into Message, Text style, Motion, Artwork and Animation line tabs beneath a sticky preview, which also holds Save and Discard. Save to update the storefront. The live preview stays in view while you edit, reshapes as you type, and uses the same renderer as the public header. It previews your message even while the switch is off.

The full top strip is one continuous edge-to-edge dot-matrix surface. Desktop contact links open from the compact Help menu beside the shopping actions; the appearance toggle remains directly accessible. The main header retains its original height, and mobile keeps its compact controls. There is no inset box or rounded frame. The billboard scrolls away with the page; only the main header and category navigation stay sticky. The billboard replaces the previous welcome/login text and plain announcement marquee. Store phone, directions, chat and appearance controls retain their existing behavior. With no message set, signed-in customers and installers see “Welcome <name>” and dealers see “Welcome <firm - name>” in the chosen text style. Visitors who are not signed in see only the drifting small and medium dots.

Choose the LED color, brightness, typeface, size, weight, style, underline and scrolling speed. Dots never move. Resting dots sit 5px apart (8px on standard-density screens), large enough to look round, and slow clouds swell small dots into medium ones. A message or artwork appears as finer dots grow in its color while the resting dots beneath shrink away, and partly covered dots become medium to round off letter edges. Editing the message morphs the dots on screen into the new words. The strip is 40px tall (36px on mobile) with at least 16 rows of message dots (14 on narrow standard-density windows), aligned to whole device pixels.

Saved colors are adapted to at least 9:1 contrast in light mode and 14:1 in dark mode before the selected strength is applied. “Still when it fits” centers short messages; wider messages scroll by passing the growth along the grid. Hover or keyboard focus pauses motion. Reduced-motion users receive the complete readable message without animation, or a still grid when there is no message.

The existing Top Line API and permissions are unchanged. Historical ambient effect fields remain compatible in saved settings but are not rendered. Text is rendered as plain text, including Unicode characters, and never interpreted as HTML. Prebuilt dot masks are written directly to the canvas; idle motion runs at half frame rate and stops offscreen or in hidden tabs.

## Artwork, emoji and choreography

Type or paste emojis alongside text, or use the emoji shortcuts. Supported system emoji fonts are sampled into colored circular dots; appearance follows the emoji fonts installed on the device.

Upload a PNG, JPEG or WebP file (up to 8 MB) in the Top Line editor. Move and resize the crop, adjust artwork size in its frame and apply it. Choose 16, 24 or 32 rows before cropping to trade bold dots against detail. The browser converts the crop to a small indexed palette of at most 64 colors, with transparency preserved. Only the compact palette and dot indices are saved in Website Settings; neither the original file nor a Cloudinary upload is stored. Artwork can appear alone or before a message, with a screen-reader description. Remove or replace it in the same editor.

Steady dots, Gentle wave, Gather & form, Ripple reveal and Soft shimmer are available in Dot choreography. Text speed controls their pace as well as scrolling. Gather & form grows scattered dots until the sentence is complete, then starts any required scrolling. Presets also animate artwork and colored emoji. Hover or keyboard focus pauses motion; hidden tabs stop updating the scene, and reduced-motion preferences show static artwork and a complete readable message.


## Fonts

Font settings offers ten typefaces, bundled through `@fontsource` so every device shows the same letters; browsers download only the one in use. Family, size, bold, italic and underline all apply to the dots and to the live preview. Characters missing from a typeface (such as ₹ or Hindi) use a system font. Older saved family values keep working.

## Animation line

Upload up to six Lottie files (`.json` or `.lottie`, under 2 MB each) to play them in a slim line (24, 32 or 40px) beneath the top line. They can repeat across the line, sit in the center or travel in either direction, at three speeds. The line works with or without a message, is hidden when switched off or empty, pauses offscreen, and shows a still frame for reduced-motion users. Empty margins are cropped automatically.

Files are converted in the browser and sanitized on the server: expressions, remote fonts and remote images are never stored or run. The JSON is kept in the `TopLineAnimation` MongoDB collection under its content hash and served from `/api/content/top-line-animations/:id` with permanent caching; website settings hold only the ids. Uploads that are not in use are removed a day later, at the next upload. The canvas renderer does not support SVG-only effects such as blur.

Deployment: run `npm ci` in `frontend` for the new dependencies, and deploy the backend before the frontend.
