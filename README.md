# Closet Pair v24

A phone-first, offline wardrobe and outfit checker.

Version 24 gives slower phones more time to detect clothing. Version 23 adds explainable color and style scoring, cleaner clothing selections and refreshed results. Version 22 detects clothing in outfit photos on-device and lets you review the highlight before scoring. Version 21 scored outfit photos from spots you tapped on your clothes. Version 20 removed the outside inspiration links. Version 19 added a first-time guide, privacy note and backup reminder (onboarding.js). Version 18 added the dark Night lime theme and matching icons. Version 17 leaves a plain background out of photo checks. Version 16 refreshed the teal visual theme and app icons. Check scores count up in a 650 ms ring, selected photos slide together, and saving gives a small bounce. The app and device reduced-motion preferences disable these effects.

- **Check** opens first. Tap **Auto-match my closet** to get up to three suggestions from saved pieces. The app offers partial pairings when a complete outfit is unavailable. Select two or more closet pieces or choose an outfit photo for one score, two reasons and a suggested change. Photo checks use the detected clothing highlight or manual spots.
- Check results and automatic suggestions can be saved directly. Saved looks include partial pairings and accessories.
- **Closet** contains search, filters, editing and Add.
- **Outfits** contains Top picks and Saved, with swap, wear, save and dislike actions.
- The header gear opens Settings, including wear history and JSON backup and restore.
- Occasion planner and wardrobe insights are hidden. Their stored data remains in backups.

Auto-match keeps a bounded set of candidates and yields between batches. Suggestions are approximate and may omit a higher-scoring combination.

The existing IndexedDB database and backup format are unchanged. Photos are processed locally. Photo checks estimate colors from the clothing mask or manual spots and cannot reliably judge fit or style. Lighting and backgrounds can affect the result.

## Run locally

Serve this folder with a static web server and open its local address. For example, from this folder run `python3 -m http.server 8000` and open `http://localhost:8000`. Service workers require localhost or HTTPS.

## Publish

Copy the contents of this folder to the publishing directory of your GitHub Pages or Cloudflare Pages site. Open the HTTPS address once to prepare offline use. If an older version appears, close and reopen the app after the update finishes.

The bundled MediaPipe library and model require no external services. Keep the entire vendor folder when deploying. See V23-NOTES.md for current changes and tests, and PHOTO-DETECTION.md for the original detector details.
