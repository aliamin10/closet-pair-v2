# Closet Pair v33

## Changes

- Check results, Auto-match and Outfits show a neutral mannequin preview. Pieces can be moved and resized for the current preview. Original photos remain available.
- Simple background removal and trimming happen in memory. If a clear cutout cannot be made, the preview shows the original photos instead. A named dress, gown, jumpsuit or romper hides the bottom in the preview. The preview does not show real fit.
- Copy this look on Check accepts a temporary styling photo. Crop it, review the upper and lower colors, optionally identify a jacket and choose shoes. Up to three color-based options can be saved using the existing saved-look system.
- The existing detector estimates upper and lower regions. It cannot identify garment cut or style, and a dress or layered outfit may need manual color correction. Complex backgrounds and similarly colored garments can defeat simple cutouts.
- No wardrobe or backup schema changes. The styling photo is not saved. Preview adjustments last for the current view.

## Checks

Tested in Chrome at 390 × 844 with an isolated browser profile. Sample clothing previews, movement and resizing, accessories, a named dress, Auto-match, saved looks, an empty closet, color correction and missing-piece messages were exercised. Backup restore preserved a saved look and wear history. Offline reload and the detector after its first online load worked in the test browser.

A real outfit photograph was processed by the detector. Its complex background could not produce a clear cutout, so the preview fell back to original photos. The detector's upper/lower split is approximate. Physical iPhone and Android devices were not tested. Offline automatic detection requires the existing model to have been cached on an earlier use. Manual color selection remains available if the model is unavailable.
