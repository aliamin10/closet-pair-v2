# Closet Pair V3 preview

A local-only, installable wardrobe app. This preview includes outfit boards, a daily suggestion, saved looks, wardrobe search, wear history, preferred formality and optional edge-based background cleanup.

## Run on a computer

Open Terminal in this folder and run:

    python3 -m http.server 8000

Open http://localhost:8000. Stop the server with Control+C.

## Test

1. On Home, select Try sample clothes.
2. Open Outfits, save a look and check the Saved tab. Tap Wear today and find the entry under Settings → View wear history.
3. Search the Wardrobe by color or name.
4. Add a photo, adjust its crop and try Remove simple background. Check the result before saving.
5. Change preferred formality in Settings and compare outfit scores.
6. Export a backup and try restoring it.

## Phone preview

Publish these files to a separate GitHub Pages repository for testing. Put index.html and the other files at the repository root. In Settings → Pages choose Deploy from a branch, main, /(root). Open the HTTPS address on your phone. Use Add to Home Screen in Safari or Install app in Chrome. After the first online load, check offline use with airplane mode.

## Notes

Background cleanup works best with a plain, contrasting background. It can remove parts of garments that resemble the background. Re-crop and save without cleanup if needed. Color matching is rule based. The daily suggestion is the highest-ranked current combination, and can repeat. Preferences currently cover formality. Photos, saved looks and history remain in browser storage. Export backups regularly because browsers can clear local storage.

The preview does not require an AI service. GitHub Pages publication is a separate step. For updates to an existing deployment, change the cache version in sw.js.
