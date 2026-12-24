# Photo detection in v22

This describes the original detector release. Version 23 adds mask cleanup and perceptual color grouping. See V23-NOTES.md for current results.

## Use

Open Check, then Take or choose a photo. Wait for the clothing detector to load, choose a photo and review the highlighted clothing. Confirm that the highlight shows only your clothing, then check the photo. Use Select my clothing to tap your side when a split is detected, or drag a box around your clothing. Fix selection lets you tap two to four clothing spots manually. The check uses the existing photo score and up to four colors.

Photos and masks stay in memory on the device. They are not uploaded or saved. The existing wardrobe database and backup format are unchanged.

## Model and licensing

The app bundles `@mediapipe/tasks-vision` 0.10.21 and Google's SelfieMulticlass 256×256 float32 model, version 1. See `vendor/NOTICE.txt` and `vendor/LICENSE-APACHE-2.0.txt`. The [Google class list](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) assigns 0 to background, 1 to hair, 2 to body skin, 3 to face skin, 4 to clothes and 5 to others/accessories. Only class 4 supplies colors. The [model card](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass) identifies Apache-2.0, as does the SDK package metadata.

## Size and offline use

The model is 16,371,837 bytes. The model plus the SDK bundle and SIMD WASM/loader total 26,287,888 bytes before HTTP compression, approximately 26.29 MB. The complete vendor directory, including the non-SIMD alternative and license files, is 35,962,245 bytes before compression. Actual transfer size depends on the host and browser. The first app launch does not load the model. Opening photo check loads the local assets and caches the selected WASM variant and model in a separate, version-stable cache. App updates retain that cache. Offline detection requires opening photo check once online and sufficient browser storage. Browsers may evict cached data. Manual picking remains available if the detector cannot start.

## Test results

Tested in desktop Chrome with a 390-pixel mobile viewport. Public, licensed test photos were resized locally. Photos are not part of the release. Tests covered a beach scene, street scenes, an indoor portrait, a mirror selfie, a white dress on a pale background, and a dark suit on a light background. The small set included visibly varied skin tones, but was not a labeled fairness study.

- Clothing highlights and photo scores appeared on the eight single-subject test images. The pale dress produced off-white and light-gray colors. Lighting, shadows and imperfect masks can add similar shades.
- The runway image contained an audience and was not automatically flagged as multiple people. The review confirmation and Select my clothing control are available for this case. A synthetic two-person composite was flagged and tapping one side enabled the check. The face-region and gap heuristics can miss people or flag a single person. This model does not identify individuals.
- A blank image triggered manual fallback. A simulated slow response and a simulated worker failure also triggered fallback. Manual taps enabled scoring.
- After assets were cached, an offline reload and photo check succeeded. The page test observed no external requests. The local test also verified that class 0, 1, 2, 3 and 5 pixels do not supply colors.
- Desktop inference took approximately 197–273 ms per image in these runs, excluding first load. This is not a phone measurement. No physical iPhone or Android device was available, so their actual times remain unmeasured. Google's [published Pixel 6 benchmark](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter#task_benchmarks) reports 217.76 ms CPU for this model's task pipeline, which is not a measurement of this app in a browser.

## Limitations

Segmentation can include background or miss clothing, particularly when colors are similar, lighting is poor, or people overlap. Inspect the highlight before scoring. Clothing laid flat may not be recognized by this person-oriented model. The app falls back to manual picking if less than 1.5% of the image is labeled clothing, the model fails, or inference exceeds the time limit. Color scoring cannot establish fit, style or personal taste.
