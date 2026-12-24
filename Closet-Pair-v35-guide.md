# Closet Pair v35

## What changed

The Outfit view layers the user's garment cutouts on a shaded tailor’s form. It preserves the proportions of the photos. A simulated opening can reveal a sweater under a jacket. Switch it off to view the closed jacket. The layout uses category and item name, so descriptive names like “long coat” or “midi dress” help. Dress recognition is based on the name. A one-piece garment hides separate bottoms in the Outfit view.

Lookbook uses all the pieces in a photo arrangement. It opens automatically if a cutout is unreliable. Originals shows the saved pictures. Under Adjust pieces & cutouts, select a piece, drag it with the panel open, use the arrows, change its size or bring it forward. Reset piece reverses those changes. These adjustments and outlines last for the current preview. Saving a look keeps the wardrobe item IDs. It does not save the layout.

Trace cutout lets you tap around an outline on the original crop. Worn photo first uses the bundled clothing detector and then lets you trace one garment. The model identifies clothing as a group and can miss details or include a nearby person. It cannot reliably distinguish a jacket from a shirt underneath. If the outline is wrong, reset and try Trace cutout. Photos with plain backgrounds, even light and a small margin work best.

The cutout worker estimates the border color and its variation, removes connected background pixels and keeps separate large components, including pairs of shoes. A small in-memory cache reuses results. Closely matching backgrounds can still fail. For new items with background removal, a copy of the original crop is kept in the item for manual correction, which increases storage and backup size. Previously removed pixels cannot be recovered from older backups.

The new photo palette samples across narrow stripes and groups similar shades in Lab color space. Small dark green differences are tested separately from gray. Use the color well beside each detected shade to correct it and tap the chip to exclude it. The coverage estimate still uses the original measured pixels. The app can show multiple colors in prints, stripes and checks. It cannot reliably identify a print type or recover true fabric color from unknown lighting. Pattern and formality remain user tags.

Copy this look selects a dominant cluster for each body region. A jacket initially takes the main upper color. Correct the jacket and inner layer separately. A manual review is important for dresses, partial portraits and layered looks. Options show how the closet colors compare. The scoring suggestions check saved pieces against the proposed color. Photo-based styling advice remains an estimate. No styling reference image is saved.

The interface uses a warm palette, serif headings, larger touch targets, a three-way preview switch and reduced-motion-aware transitions. The existing local model and cache are reused. No new libraries or external services were added.

## Install over v34 on GitHub Pages

1. On the iPhone, open the existing app in the same browser or Home Screen installation you normally use. In Settings, select Export JSON and save it in Files. Keep site data intact.
2. On your computer extract closet-pair-v35-update.zip. Use this package only on a complete v34 installation.
3. In GitHub open aliamin10/closet-pair-v2. Check Settings → Pages for the publishing branch and folder. In Code open that branch and the folder containing the current index.html. For a main branch root deployment, use main and the repository root.
4. Choose Add file → Upload files. Drag the extracted files together directly alongside index.html. Leave vendor and all unchanged files in place. Do not upload the ZIP or put the files in a new subfolder.
5. Review the changes, enter “Update Closet Pair to v35” and commit directly to the publishing branch if you manage it. If branch protections require a pull request, merge it through the usual review process.
6. Wait for the Pages deployment to finish successfully in Actions. Open the same Pages address on the phone while online, reload, close the app and reopen. Do not clear site storage or uninstall to force an update.

## iPhone check

- In Check → Pick closet items, select a top and bottom and tap Check match. Look for Outfit, Lookbook and Originals. Adjust a piece, switch views, save the look and open Outfits → Saved.
- Choose Check a photo. Crop to one person, inspect the highlight and correct a shade before scoring. Open Copy this look, crop again and review upper and lower colors. Select shoes and optionally a jacket before finding matches.
- Let the detector finish once online. Then try Airplane Mode, reopen the app and repeat the test. Background cache eviction or storage limits may require another online visit.
- Verify existing looks and wear history. Only import the backup if needed because importing replaces the current wardrobe.

## Verification and limitations

- Chrome at 390 × 844 and desktop at 1280 × 900. Verified the empty closet, Check, sample clothing, preview switches, manual tracing, size controls, Auto-match and saved outfits. Checked high contrast and reduced motion together. No horizontal page overflow in the measured views.
- Rendered synthetic dark green jacket with cream sweater, black jeans, brown shoes and bag, navy top with beige trousers, and name-based dress and long-coat layouts. Synthetic samples use the existing simplified drawings. These checks verify placement only. Two separate foreground blocks both survived trimming.
- Three equal synthetic stripes measured 33.4%, 33.3% and 33.3%. Dark green, charcoal, navy, black, beige, tan, cream, olive, off-white, burgundy and brown were checked with color values. Identical white-on-white failed segmentation as expected. Near-white on white and dark gray on black produced cutouts.
- One real runway photo produced six palette entries. After a manual color change the animated score reached 74. Copy this look produced an option after color correction, and the missing jacket message appeared for an unavailable green. The plain-background cutout failed on that photo. Lookbook opened and Worn photo produced a mask for tracing. A simulated two-person label map triggered the multiple-person test. No real group-photo trial or color calibration was performed.
- Auto-match returned three options from 100 synthetic items in about 97 ms on the test computer, excluding preview rendering. Preview images load near the viewport.
- Checked the export payload and imported a test backup. Nine items, one saved look and one wear record survived offline reload. The detector ran offline after caching. Both the form and worker were present in the offline cache.
- No physical iPhone, Android or Safari trial. The form is a two-dimensional composition. It cannot infer body geometry, real garment drape, accurate fit or hidden fabric. Photo accuracy depends on lighting, framing and contrast. No external service or additional model was added.

## Files to upload over v34

- app.js
- copy-look.js
- cut-worker.js
- form.svg
- index.html
- look-analysis.js
- manifest.webmanifest
- mannequin.js
- onboarding.js
- outfit-insights.js
- photo-detection.js
- photo-palette.js
- share.js
- style.css
- sw.js
