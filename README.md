# Closet Pair

A phone-first, local-only wardrobe PWA. Built with plain HTML, CSS and JavaScript.

## Try it

Serve this folder with any static web server. For a computer with Python installed, run `python3 -m http.server 8000` from this folder and open http://localhost:8000. Use “Try sample clothes” on Home, then open Outfits. Add a photo, adjust the crop, apply it, check the color and tags, and save. Edit or delete items in Wardrobe. Settings contains JSON backup and high contrast.

## Test on a phone

Publish the contents of this folder to a free static HTTPS host such as GitHub Pages. Open the published address on your phone. Use the browser’s Add to Home Screen or Install option when available. After the first successful online load and service worker installation, turn on airplane mode and reload to check offline use. A plain HTTP LAN address generally cannot enable installation or offline service workers.

## Publish on GitHub Pages

Place these files in a repository, then enable Pages in the repository’s Settings → Pages and choose the branch and folder containing index.html. The relative paths support a repository subdirectory. Hosting only serves app files. Wardrobe photos remain in the browser’s IndexedDB.

## Matching rules

Each combination contains a top, bottom and shoes, with an optional outerwear item. The score starts at 60. Neutrals add 4 each up to 12. Hues within 35 degrees add 7 per pair, and near-opposites add 5. Some intermediate hue distances subtract 5. More than two bright colors subtract 9 per extra bright color. Multiple non-solid patterns subtract 9 per extra pattern. Matching formality adds 7, and a formality spread subtracts 7 per level. A dislike subtracts 12, up to 40. Scores are capped at 100.

For example, a navy top, gray trousers and brown shoes can benefit from neutral anchors and matched formality. A bright yellow striped top, bright green patterned trousers and formal shoes can lose points for competing patterns and formality. These are heuristics, not a stylist’s judgment.

## Limitations

Color detection samples the center of the crop and can mistake a background for fabric. Correct it with the color picker. Accessories are stored and tagged but do not participate in version 1 combinations. The missing-item tip counts possible combinations, including optional outerwear, without judging their quality. Exhaustive ranking is designed for small wardrobes. Browser storage can be cleared or evicted, so export backups regularly. Import replaces the wardrobe after confirmation. Installation behavior varies by browser.

## Source map

- index.html and style.css: responsive screens and display
- app.js: local data, sample clothes, crop, wardrobe, scoring, feedback and backups
- manifest.webmanifest, icons and sw.js: installation and offline app cache

To publish changes, update the cache version in sw.js so installed clients receive the new app files.
