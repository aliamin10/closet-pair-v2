'use strict';
// First-time guide, privacy note and backup reminder. Flags stay in this browser.
function flag(k){try{return Number(localStorage.getItem('closet-pair-'+k))||0}catch{return 0}}
function setFlag(k,v){try{localStorage.setItem('closet-pair-'+k,String(v))}catch{}}
const PRIVACY='Your photos and closet stay in this browser on this device and are not uploaded. Clearing browser data or removing the app can erase them, so keep a backup.';
function ownItems(){return items.filter(i=>!/^Sample (top|bottom|shoes|outerwear|accessory)$/.test(i.name))}
function guideCard(){
let own=ownItems(),n=own.length;
if(flag('guide-done')||n>=10)return '';
let need=(own.some(isPreviewDress)?['shoes']:['top','bottom','shoes']).filter(c=>!own.some(i=>i.category===c));
return '<section class="panel notecard" id="guide"><h2>Set up your closet</h2><p>'+(need.length?'Pair shoes with a one-piece or with separates. You still need '+need.join(', ')+'.':'You can build a complete look now. About 10 pieces gives better suggestions.')+'</p><progress max="10" value="'+n+'" aria-label="Pieces added"></progress><p class="muted">'+n+' of 10 pieces added</p><p class="muted">Use daylight or a bright room, lay the piece flat on a plain background and leave a little background around it.</p><p class="muted">'+PRIVACY+'</p><div class="actions"><button id="guideAdd">Add a piece</button><button class="secondary" id="guideSkip">Skip</button></div></section>';
}
function backupCard(){
if(ownItems().length-flag('backed-up')<5)return '';
return '<section class="panel notecard" id="backupNote"><strong>Back up your closet</strong><p class="muted">You have added several pieces since your last backup.</p><div class="actions"><button id="backupGo">Go to backup</button><button class="secondary" id="backupLater">Later</button></div></section>';
}
function showNotes(){
$('#guide')?.remove();$('#backupNote')?.remove();
let anchor=main.querySelector('.checkchoices')||main.querySelector('#search')?.previousElementSibling;
if(!anchor)return;
if(anchor.matches('.checkchoices'))main.insertAdjacentHTML('beforeend',backupCard()||guideCard());else anchor.insertAdjacentHTML('beforebegin',backupCard()||guideCard());
if($('#guide')){$('#guideAdd').onclick=()=>startAdd();$('#guideSkip').onclick=()=>{setFlag('guide-done',1);$('#guide').remove()}}
if($('#backupNote')){$('#backupGo').onclick=()=>{go('settings');$('#export').scrollIntoView({block:'center'})};$('#backupLater').onclick=()=>{setFlag('backed-up',ownItems().length);showNotes()}}
}
const baseCheck=checkPage,baseCloset=wardrobe,baseSettings=settings;
checkPage=function(){baseCheck();showNotes()};
wardrobe=function(){baseCloset();showNotes()};
settings=function(){
baseSettings();
$('#export').addEventListener('click',()=>setFlag('backed-up',ownItems().length));
main.insertAdjacentHTML('beforeend','<section class="panel notecard"><h2>Privacy</h2><p>'+PRIVACY+'</p></section>');
};
