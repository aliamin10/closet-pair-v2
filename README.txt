Closet Pair v65 | Private release candidate

Keep this build off the public site while phone testing and review of the
model distribution terms are pending. It contains the complete static
app and both local model runtimes. It contains no personal photos or data.
Serve the extracted folder on localhost or a private HTTPS test site.
Opening index.html as a file does not support workers or offline setup.
Use test data. Keep your previous ZIP and export a backup before testing.

The garment detector accepts garment-1/image.onnx at the root of the
app or under vendor. For the v65 update, keep the existing model in
either location. Use Edit > Recheck photo to refresh an existing item.

v65 checks the direction, sleeve shape and visible front fastenings
of flat clothing before suggesting a type. It compares shadows and
midtones for blue casts on black, and groups continuous shades of one
fabric. Percentages estimate the visible fabric area. For difficult
lighting, check the swatches and category before saving. For items
already saved, use Closet > Edit > Recheck photo and then Save.
Manually choosing a color or category during an edit keeps that choice
when rechecking the same photo. A new crop starts a fresh analysis.

v64 adds 1× to 8× zoom in Closet > Add item. Pinch or use the slider,
drag to position and choose Full screen for a larger view. Use crop
returns to the editor. Apply crop & analyze confirms the framing.
For recognition, keep the whole garment in view. Tap a saved Closet
photo to inspect details without changing the crop, tags or colors.
In Check a photo and Copy this look, Zoom & crop magnifies the
current box. Reset crop restores the whole photo. Tight crops and
small originals have fewer pixels. New JPEG crops keep up to 1440 px
on their long edge. Background removal keeps its 850 px limit.

v63 compares the whole photo and cutout for close calls between
long-sleeved tops. Review the category before saving. You can change
it in the dropdown, even if it is missing from the quick choices.
A manual selection stays selected if you recheck the same photo
during this edit. Existing items stay as saved until you edit them.

In Check a photo, a single garment against a plain background can now
use the existing item cutout when the outfit detector misses fabric.
Check the full-color outline before confirming. For a poor selection,
try Adjust crop or Fix selection. Use Pick pieces to compare separate
item photos. The original photo is unchanged and stays on the device.

v61 uses one color name per swatch across Closet, photo review and Shop.
The color reader separates subtle dyes from gray and keeps the selected
clothes in their original colors during review. Tap the fabric in Pick
pieces or Edit to correct the matching color. Use an evenly lit patch.
Strong colored light, glare and busy backgrounds can still affect the result.
Saved color values are never rewritten automatically. Names may change.

To test automatic analysis, open Check > Pick pieces > Choose photos. Add several pieces or try sample clothes.
Tap Auto-match, save a look, then run Auto-match again. For closet looks,
open More details to tap Wear today or Dislike. Undo is available briefly.
Open Outfits > Top picks to see how your choices affect new suggestions.
Try selecting one piece and asking Auto-match to complete the look.

Personalization starts on. Turn it off in Settings > Style preferences
to ignore saved looks, wears and similar dislikes without losing history.
The preferred formality and direct dislikes still affect ranking. The
setting is included in JSON backups. Old backups start with this enabled.
The app derives preferences locally at each search from existing records.
Repeated wear carries more weight than a save. Personal boosts are capped,
and fall to zero for poor matches. A dislike applies most strongly to the
specific look and also lowers variations with the same main pieces.
Main colors, patterns and formality determine the displayed match score.
Style tags and secondary colors covering at least 5% help order similar
matches. A manual custom color overrides the detected palette for ranking.
No additional model or account is needed for personalization.

Choose photos or apply a crop to estimate garment colors automatically.
Tap a swatch or set the matching color by hand. The percentages estimate
visible fabric in the photo. Small colors below 5% are omitted. Up to four
are shown, so the shares may total less than 100%. Recheck photo in Edit
only affects the item after you save it.

The garment model suggests a clothing type, pattern and style. Crops work
best with one visible garment. Verify tags before saving. Sporty and
streetwear count as casual for scoring. Checks and prints count as patterned.
The AI cutout comparison remains separate and optional. Existing photos
and tags are only reanalyzed when you tap Recheck photo in Edit.

Check > Pick pieces > Auto-match suggests looks with saved or uploaded
photos. Include in match controls the current selection. Save pieces keeps
all new photos. Check > Pick pieces > Refine edges opens a photo picker
for new and saved pieces. You can also use Closet > Add/Edit. For new
Closet photos, apply the crop first. Choose Refine edges > Run on device.
Compare the edges on light and dark backgrounds. Choose Use AI cutout or
Cancel. Save the item to keep it. Review cutout > Use standard reverses
the choice. Existing photos and color tags remain in place. Refined PNGs
increase storage use and backup size. Only choose them if they look better.

The default cutout is unchanged. The first garment analysis downloads
about 25 MB of local files. Run once online and allow the site to finish
caching before testing offline. The full-outfit photo detector is separate.
Open Check a photo once online to prepare that model for offline use too.
If storage is cleared or the cache is evicted, reconnect before retrying.
There is no Python server, CDN, or remote photo processing.

Save look adds only new pieces in that outfit to Closet. More details
keeps Save card available for temporary uploads. Review ambiguous photos
using the suggested categories or the full category list. In Settings, open App & offline to check cached tools, updates and credits.
Before restoring a backup, verify the item counts in the confirmation.
Older backups remain supported. Keep exported files private.

The small category classifier uses a softmax layer trained on TinyCLIP
features from 3,068 public train examples. Alexey Grigorev, CC0 1.0.
https://github.com/alexeygrigorev/clothing-dataset-small
The model covers a limited set of categories. Check every suggestion.
The progress label shows when the app is loading, finding fabric, reading
colors or suggesting tags. If you skip a long wait, check the fields and
use Edit > Recheck photo to try again.

Still pending
- Real iPhone and Android checks, including camera, native sharing,
  memory usage and offline reopening on both phones.
- Model distribution review and release approval.
