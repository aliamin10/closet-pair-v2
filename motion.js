'use strict';
let reduceMotion=false;
// Add a visual ring to each report score. The number remains visible immediately.
function decorateScores(){
document.querySelectorAll('.reportScores > div').forEach(el=>{
if(el.dataset.ringReady)return;
let number=el.querySelector('strong'),value=Number(number?.textContent);
if(!number||!Number.isFinite(value)||value<0||value>100)return;
el.dataset.ringReady='true';
let ns='http://www.w3.org/2000/svg',ring=document.createElementNS(ns,'svg');
ring.setAttribute('viewBox','0 0 48 48');ring.setAttribute('aria-hidden','true');ring.classList.add('score-ring');
for(let type of ['track','fill']){
let circle=document.createElementNS(ns,'circle');circle.setAttribute('cx','24');circle.setAttribute('cy','24');circle.setAttribute('r','20');circle.setAttribute('pathLength','100');circle.classList.add(type);
if(type==='fill'){circle.style.setProperty('--remaining',String(100-value));circle.setAttribute('stroke-dasharray','100');circle.setAttribute('stroke-dashoffset',String(100-value))}
ring.append(circle)
}
let wrap=document.createElement('div');wrap.className='ring-wrap';number.replaceWith(wrap);wrap.append(ring,number)
})
}
const motionObserver=new MutationObserver(()=>decorateScores());
motionObserver.observe(document.body,{childList:true,subtree:true});
decorateScores();

// Keep the numeric score and its ring in sync, with a static accessible value.
const scoreFinishes=new Set();
const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
function motionReduced(){return reduceMotion||motionPreference.matches}
function finishScoreAnimations(){[...scoreFinishes].forEach(f=>f())}
const onMotionChange=()=>{if(motionReduced())finishScoreAnimations()};
if(motionPreference.addEventListener)motionPreference.addEventListener('change',onMotionChange);
else if(motionPreference.addListener)motionPreference.addListener(onMotionChange);
function animateCheckScore(root){
let ring=root.querySelector('[data-check-score]');if(!ring)return;
let target=Number(ring.dataset.checkScore),number=ring.querySelector('.ringNumber'),progress=ring.querySelector('.ringProgress'),frame=0;
function draw(value){number.textContent=String(Math.round(value));progress.setAttribute('stroke-dashoffset',String(100-value));progress.style.opacity=value>0?'1':'0'}
function finish(){cancelAnimationFrame(frame);draw(target);scoreFinishes.delete(finish)}
if(motionReduced()){draw(target);return}
draw(0);scoreFinishes.add(finish);
let start=performance.now();
function tick(now){
if(!ring.isConnected){scoreFinishes.delete(finish);return}
if(motionReduced()){finish();return}
let t=Math.max(0,Math.min(1,(now-start)/650));
draw(target*(1-(1-t)**3));
if(t<1)frame=requestAnimationFrame(tick);else finish()
}
frame=requestAnimationFrame(tick)
}
function playSaveFeedback(button){
if(!button||motionReduced())return;
button.classList.remove('saveBounce');void button.offsetWidth;button.classList.add('saveBounce');
button.addEventListener('animationend',()=>button.classList.remove('saveBounce'),{once:true})
}
