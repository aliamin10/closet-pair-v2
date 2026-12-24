# Closet Pair v23

## Changes

- Check and outfit ranking use an updated, explainable score. Color harmony, light/dark contrast, bright-color competition, tagged patterns and formality contribute to the result. Dislikes still lower saved combination rankings.
- Expand **How this was scored** to see the reasoning. Photo checks use colors only and cannot reliably infer fabric, fit or formality.
- Clothing masks discard small isolated regions and, where enough area remains, sample away from mask edges. Color grouping uses perceptual color distance to reduce duplicate shades.
- Results and photo review have clearer spacing, a subtle arrival animation and improved touch targets. Reduced-motion and high-contrast settings remain supported.
- Existing wardrobe storage and backup formats are unchanged. MediaPipe assets and their offline cache are unchanged.

## Try it

1. Open Check and select a few closet items, or choose a photo.
2. Open **How this was scored** after checking a look.
3. For a photo, review the highlight and use **Fix selection** or **Select my clothing** if needed.
4. On the first photo check, allow the bundled detector to load. After it has been cached, try the check offline.

## Tests

Local desktop Chrome was set to a 390-pixel mobile viewport. Sample-item checks showed the explanation panel, and reduced-motion detection responded to the emulated device preference. A synthetic complementary pairing scored 88/100 and a contrasting-pattern/formality example scored 39/100. A 100-item search returned 32 candidates in approximately 34 ms in one desktop run. This is not a phone performance measurement.

Public beach, street, indoor, mirror, pale-background and dark-suit photos produced highlights and scores. A two-person composite prompted selection; blank photos, simulated slow processing and simulated detector failure offered manual picking. An offline reload and photo check passed. No external requests were observed in the browser test.

The runway photo with an audience was not reliably identified as a group. Review the highlight before confirming. Pale clothing may still blend into a pale background, and lighting can change the sampled colors. These tests are not a formal accuracy study. Physical iPhone and Android devices were unavailable for testing.

The bundled detector is approximately 26.29 MB for the model, SDK and SIMD runtime before compression. See PHOTO-DETECTION.md and vendor/NOTICE.txt for model and license details.
