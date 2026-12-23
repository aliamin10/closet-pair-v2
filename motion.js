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
