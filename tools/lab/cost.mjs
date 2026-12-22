// time of the game's own rendered frames (software drawing, so only the ratio between two versions means anything). MODE MAP W H
import {boot} from './harness.mjs';
const {page,start,tick,fr}=await boot({W:+(process.env.W||640),HH:+(process.env.H||360),query:'?x'+(process.env.Q||'')});await start(process.env.MODE||'duel',process.env.MAP||'arena');await fr(2,1/30);await tick(220);await new Promise(r=>setTimeout(r,2500));await fr(2);
if(process.env.EV)await page.evaluate(s=>new Function('g',s)(window.__game),process.env.EV);
const r=await page.evaluate(()=>{const g=window.__game,R=g.renderer,gl=R.getContext(),px=new Uint8Array(4);let t=[],now=performance.now()+1e6;R.info.autoReset=false;let tri=0,calls=0;for(let i=0;i<6;i++){R.info.reset();const a=performance.now();now+=16.7;window.__inManual=1;try{window.__frameFn(now);}finally{window.__inManual=0;}gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a);tri=Math.max(tri,R.info.render.triangles);calls=Math.max(calls,R.info.render.calls);}
 return {ms:t.map(x=>Math.round(x)),tri,calls,passes:g.composer.passes.map(p=>p.constructor.name+(p.enabled?'':'-off')).join(' '),pr:R.getPixelRatio(),sh:0};});
console.log(process.env.MODE||'duel',process.env.MAP||'arena',JSON.stringify(r));process.exit(0);
