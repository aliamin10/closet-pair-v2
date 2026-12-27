'use strict';
// First-time guide, privacy note and backup reminder. Flags stay in this browser.
function flag(k){try{return Number(localStorage.getItem('closet-pair-'+k))||0}catch{return 0}}
function setFlag(k,v){try{localStorage.setItem('closet-pair-'+k,String(v))}catch{}}
const PRIVACY='Your photos and closet stay in this browser on this device and are not uploaded. Clearing browser data or removing the app can erase them, so keep a backup.';
function ownItems(){return items.filter(i=>!/^Sample (top|bottom|shoes|outerwear|accessory)$/.test(i.name))}
function guideCard(){
let own=ownItems(),n=own.length;
if(!n||flag('guide-done')||n>=10)return '';
let need=(own.some(isPreviewDress)?['shoes']:['top','bottom','shoes']).filter(c=>!own.some(i=>i.category===c));
return '<section class="panel notecard" id="guide"><h2>Set up your closet</h2><p>'+(need.length?'For a complete look, add '+need.join(', ')+'.':'You can build a complete look now. About 10 pieces gives better suggestions.')+'</p><progress max="10" value="'+n+'" aria-label="Pieces added"></progress><p class="muted">'+n+' of 10 pieces added</p><p class="muted">Try daylight and a plain background.</p><p class="muted">'+PRIVACY+'</p><div class="actions"><button id="guideAdd">Add a piece</button><button class="secondary" id="guideSkip">Skip</button></div></section>';
}
function backupCard(){
if(ownItems().length-flag('backed-up')<5)return '';
return '<section class="panel notecard" id="backupNote"><strong>Back up your closet</strong><p class="muted">You have added several pieces since your last backup.</p><div class="actions"><button id="backupGo">Go to backup</button><button class="secondary" id="backupLater">Later</button></div></section>';
}
function showNotes(){
$('#guide')?.remove();$('#backupNote')?.remove();
let anchor=main.querySelector('.checkchoices')||main.querySelector('#search')?.previousElementSibling;
if(!anchor)return;
main.insertAdjacentHTML('beforeend',backupCard()||guideCard());
if($('#guide')){$('#guideAdd').onclick=()=>startAdd();$('#guideSkip').onclick=()=>{setFlag('guide-done',1);$('#guide').remove()}}
if($('#backupNote')){$('#backupGo').onclick=()=>{go('settings');$('#export').scrollIntoView({block:'center'})};$('#backupLater').onclick=()=>{setFlag('backed-up',ownItems().length);showNotes()}}
}
const baseCheck=checkPage,baseCloset=wardrobe,baseSettings=settings;
checkPage=function(){baseCheck();showNotes()};
wardrobe=function(){baseCloset();showNotes()};
settings=function(){
baseSettings();
main.querySelector('h1').insertAdjacentHTML('afterend',`
<section class="panel">
 <details class="more-details" style="border:0;margin:0;padding:0">
  <summary>How to use Closet Pair</summary>
  <p>Start with two pieces you’re thinking of wearing, or check a whole outfit in one photo.</p>
  <dl>
   <dt>Check → Pick pieces</dt>
   <dd>Select two or more pieces from your closet or tap Choose photos. Check the suggested categories and colors, then tap Check match. Save the pieces to keep new photos. Review your tags before saving.</dd>
   <dt>Garment colors</dt>
   <dd>Choose photos or apply a crop in Closet. We estimate up to four colors inside each garment. Tap one to make it the matching color. First use loads about 25 MB on this device.</dd>
   <dt>Suggested tags</dt>
   <dd>Use one photo per garment. Review the suggested category, pattern and style before saving. Edit → Recheck photo replaces the draft suggestions. Save to keep them. Streetwear and sporty count as casual, and checks and prints count as patterned.</dd>
   <dt>Refine edges</dt>
   <dd>Choose one piece from your phone or closet. Tap Run on device, then compare the edges. You can keep the standard photo or use the AI cutout. Save new pieces to keep them.</dd>
   <dt>Auto-match</dt>
   <dd>Tap Auto-match for suggestions from your closet. Select a favorite or upload pieces first to match around them. Two tops count as alternatives. Use this match selects the suggested pieces.</dd>
   <dt>Personalized suggestions</dt>
   <dd>Save a look or open More details to record a wear or dislike. Run Auto-match again or visit Top picks. Closet Pair favors pieces and pairings you return to, and shows similar outfits less often after a dislike. Scores stay consistent. Turn personalization off in Settings at any time.</dd>
   <dt>Check a photo</dt>
   <dd>Crop around one person. Review the highlighted clothes, correct any colors and confirm the selection to see a score out of 100 and a styling tip.</dd>
   <dt>Copy this look</dt>
   <dd>Choose an inspiration photo, select separates or a one-piece and check the colors. Find pieces in your closet with similar colors. The cut and fit may differ.</dd>
   <dt>Shop check</dt>
   <dd>Choose a photo and tap the item you’re considering to see which of your clothes go with its color.</dd>
   <dt>Closet</dt>
   <dd>Tap Add to photograph or upload a piece. Crop it, check the color and category, then set the pattern and formality. Use Refine edges for tricky edges. Compare both previews, choose one and save the item. Run it once online to cache the model. Search or filter to edit or remove pieces.</dd>
   <dt>Outfits</dt>
   <dd>Browse Top picks or revisit Saved. Preview the outfit board, swap a piece, save, share or dislike a look. Tap Wear today to record it in Settings → Wear history.</dd>
   <dt>Settings and backups</dt>
   <dd>Choose Original or Dark, turn on high contrast or reduce motion. Use Export JSON before changing phones or clearing browser data. Import JSON replaces the current closet.</dd>
   <dt>Privacy and offline use</dt>
   <dd>Photo check shares just your score card unless you include your photo. No account needed. Your closet stays in this browser on this device. Before going offline, open Check a photo while online and wait for the detector to load.</dd>
  </dl>
 </details>
</section>`);
$('#export').addEventListener('click',()=>setFlag('backed-up',ownItems().length));
main.insertAdjacentHTML('beforeend','<section class="panel notecard"><h2>Privacy</h2><p>'+PRIVACY+'</p></section>');
};
