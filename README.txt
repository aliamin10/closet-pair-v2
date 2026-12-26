Closet Pair v56 | Private development build

Keep this build off the public site while phone testing and review of the
model distribution terms are pending. It contains the complete static
app and both local model runtimes. It contains no personal photos or data.
Serve the extracted folder on localhost or a private HTTPS test site.
Opening index.html as a file does not support workers or offline setup.
Use test data. Keep your previous ZIP and export a backup before testing.

Test all three updates here. Add several pieces or try sample clothes.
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
all new photos. Check > Pick pieces > AI cutout opens a photo picker
for new and saved pieces. You can also use Closet > Add/Edit. For new
Closet photos, apply the crop first. Choose Try AI cutout > Run on device.
Compare the edges on light and dark backgrounds. Choose Use AI cutout or
Cancel. Save the item to keep it. Review AI cutout > Use standard reverses
the choice. Existing photos and color tags remain in place. Refined PNGs
increase storage use and backup size. Only choose them if they look better.

The default cutout is unchanged. The first garment analysis downloads
about 25 MB of local files. Run once online and allow the site to finish
caching before testing offline. The full-outfit photo detector is separate.
Open Check a photo once online to prepare that model for offline use too.
If storage is cleared or the cache is evicted, reconnect before retrying.
There is no Python server, CDN, or remote photo processing.

Still pending
- Real iPhone and Android checks, including camera, native sharing,
  memory usage and offline reopening on both phones.
- 27 more garment examples for the planned 30-photo comparison.
- Model distribution review and release approval.
