'use strict';
// Original flat sketches for the empty closet and new sample pieces only.
// The outfit board always uses the photo already stored on each item.
const CollectionArt=(()=>{
 function draw(ctx,cat,color,pattern){
  const shade='rgba(26,18,13,.23)',light='rgba(255,252,235,.65)';
  function path(d,fill,line=shade,width=1.8){
   const p=new Path2D(d);
   if(fill){ctx.fillStyle=fill;ctx.fill(p)}
   if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke(p)}
   return p;
  }
  function fabric(d){
   const shape=path(d,color);
   ctx.save();ctx.clip(shape);
   if(pattern!=='solid'){
    ctx.fillStyle=light;
    for(let y=68;y<264;y+=19){
     ctx.fillRect(0,y,320,5);
     if(pattern!=='striped')ctx.fillRect(y,0,5,320);
    }
   }
   const sheen=ctx.createLinearGradient(50,60,280,87);
   for(const [n,c] of [[0,'#0002'],[.13,'#fff1'],[.24,'#0002'],[.33,'#fff1'],[.55,'#0001'],[.72,'#fff1'],[.82,'#0002'],[.97,'#fff1']])sheen.addColorStop(n,c);
   ctx.fillStyle=sheen;ctx.fillRect(0,0,320,320);
   ctx.restore();
  }
  const stitch=(d)=>{ctx.setLineDash([2,3]);path(d,null,'#fff9',1.25);ctx.setLineDash([])};
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(cat==='top'){
   fabric('M120 34 Q160 49 200 34 L250 55 Q259 59 262 69 L306 235 L268 247 L229 125 L235 275 Q160 283 85 275 L91 125 L52 247 L14 235 L58 69 Q61 59 70 55 Z');
   path('M120 34 Q160 48 200 34 C199 85 121 85 120 34Z','#23160638');
   path('M116 36 C118 96 202 96 204 36 L194 35 C191 79 129 79 126 35Z',color);
   path('M14 235L52 247 46 268 8 257Z M268 247L306 235 312 257 274 268Z M85 257 Q160 265 235 257 L235 275 Q160 283 85 275Z',color);
   path('M73 57Q99 78 91 125 M247 57Q221 78 229 125 M92 128L101 109M228 128L219 109',null);
   stitch('M120 37 C122 88 198 88 200 37 M90 261 Q160 268 230 261 M12 253L46 263 M308 253L274 263');
  }else if(cat==='bottom'){
   fabric('M101 17 Q160 22 219 17 L231 73 Q235 147 248 298 L175 300 160 116 145 300 72 298 Q85 147 89 73Z');
   path('M101 17 Q160 22 219 17 L222 32 Q160 38 98 32Z',color);
   path('M90 77Q126 68 127 35 M230 77Q194 68 193 35 M160 36L160 116 M175 36V80Q175 92 160 93 M120 17L118 37 M200 17L202 37 M73 289L145 291 M247 289L175 291',null);
   path('M159 110L143 299H131L149 123 128 99Z M162 110L175 299H187L171 123 193 99Z','#160b0b19',null);
   path('M158 26a3 3 0 1 0 6 0a3 3 0 1 0 -6 0','#c7a573');
   stitch('M95 81Q130 70 131 37 M225 81Q190 70 189 37 M96 85L79 286 M224 85L241 286 M140 295L80 293 M180 295L240 293');
  }else if(cat==='outerwear'){
   fabric('M122 30L198 30 257 57Q265 62 267 80 L308 259 270 268 234 127 241 282 79 282 86 127 50 268 12 259 53 80 Q55 62 63 57Z');
   path('M117 31L160 142 203 31Z','#21150e77');
   path('M118 29 L90 86 119 79 102 103 165 193 161 137Z M202 29 L230 86 201 79 218 103 158 187 159 137Z',color);
   path('M119 29L160 140 201 29 M158 183V281 M68 57Q94 76 86 127 M252 57Q226 76 234 127 M87 130L98 160 M233 130L222 160',null);
   path('M91 198L137 194 138 209 92 213Z M229 198L183 194 182 209 228 213Z M181 124L218 121 219 129 181 132Z',color);
   stitch('M85 276H153V194 M165 276H235 M17 255L47 263 M303 255L273 263 M95 82L117 38 M225 82L203 38');
   for(const y of [188,223,258])path('M166 '+y+'a4 4 0 1 0 8 0a4 4 0 1 0 -8 0','#38241b',light,1.2);
  }else if(cat==='shoes'){
   fabric('M28 201 L36 132Q37 122 46 128 Q88 155 129 111 L171 149 Q185 163 253 169 Q297 173 297 202Z');
   path('M25 196 Q174 201 294 190 L299 200 Q303 217 252 218 L25 218Z','#e9decb');
   path('M45 145Q93 174 136 129 M52 149L51 194 M134 133L114 193 M180 159L142 195 M237 169Q243 179 241 192',null);
   for(let i=0;i<4;i++)path('M'+(115+i*13)+' '+(142+i*8)+'l20 -10',null,light,5);
   stitch('M34 207 Q223 212 286 201');
  }else{
   path('M110 127V86C110 14 210 14 210 86V127',null,color,10);
   fabric('M62 100H258L278 261H42Z');
   path('M62 100L84 167H236L258 100Z',color);
   path('M147 157h26v16h-26Z','#c9a55c');
  }
  ctx.restore();
 }
 function sample(cat,hex,pattern){
  const c=document.createElement('canvas');c.width=c.height=320;
  draw(c.getContext('2d'),cat,hex,pattern);
  return c.toDataURL('image/png');
 }
 function cover(c){
  const ctx=c.getContext('2d');
  ctx.scale(3,3);
  const pieces=[['bottom','#344758',252,84,.16,.54],['top','#e6d9c0',80,85,-.18,.48],['outerwear','#99573e',164,90,-.02,.56]];
  for(const [cat,hex,x,y,angle,size] of pieces){
   const temp=document.createElement('canvas');temp.width=temp.height=640;
   const art=temp.getContext('2d');art.scale(2,2);draw(art,cat,hex,'solid');
   ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);
   ctx.shadowColor='#2a180d4d';ctx.shadowBlur=20;ctx.shadowOffsetY=11;
   ctx.drawImage(temp,-160,-160,320,320);ctx.restore();
  }
 }
 return {sample,cover};
})();
