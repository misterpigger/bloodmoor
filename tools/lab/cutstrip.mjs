// one cut, frame by frame, seen from behind (own side) and from the front. WEP, MV=x0,y0,x1,y1 (screen 0..1), DUR, T=frames list, Q, OUT, NAME
import {boot} from './harness.mjs';import fs from 'fs';import {execSync} from 'child_process';
const OUT=process.env.OUT||'cut',NAME=process.env.NAME||'c';fs.mkdirSync(OUT,{recursive:true});const WEP=process.env.WEP||'longsword',MV=(process.env.MV||'.86,.14,.18,.72').split(',').map(Number),DUR=+(process.env.DUR||.2),T=(process.env.T||'34,38,41,43,45,47,50,56,66').split(',').map(Number);
const {browser,page,logs,fr,shot}=await (async()=>{const b=await boot({W:330,HH:420,query:'?x'+(process.env.Q||'')});await b.start('duel','arena');return b;})();
await page.evaluate(async w=>{const g=window.__game,P=g.player;const st=document.createElement('style');st.textContent='#hud,#prompt,#lock,.panel,body>div{visibility:hidden!important}canvas{visibility:visible!important}';document.head.appendChild(st);for(let k=0;k<230;k++)g.logic(1/60);
  for(const f of g.fighters)if(f!==P){f.think=()=>{};f.pos.x+=40;}for(const s of ['head','body','arms','legs'])P.unequip&&P.unequip(s);window.__relook(P,Object.assign({},P.look,{b:0,o:1,ft:1,bl:0}));
  if(P.sword.def.id!==w){g.spawnWeaponLoot(g.WEAPONS[w],P.pos.x,P.pos.z);g.pickUp(P,g.loot[g.loot.length-1]);}for(let k=0;k<40;k++)g.logic(1/60);g.input.locked=false;},WEP);
await new Promise(r=>setTimeout(r,3000));const files=[];let i=0;
for(const t of T){await page.evaluate(([i,t,MV,DUR])=>{const g=window.__game,P=g.player,input=g.input;window.__pause=false;for(;i<t;i++){const s=i/60,u=Math.min(1,Math.max(0,(s-.6)/DUR));input.locked=false;P.stamina=100;P.ctrl.z=.46;
    if(s<.6){input.mx=MV[0];input.my=MV[1];input.lmb=false;}else{input.mx=MV[0]+(MV[2]-MV[0])*u;input.my=MV[1]+(MV[3]-MV[1])*u;input.lmb=true;}g.logic(1/60);}},[i,t,MV,DUR]);i=t;
  for(const c of [[.6,1.9,-2.3,0,1.05,.2],[-1.2,1.5,2.4,0,1.05,0]]){await page.evaluate(c=>{const g=window.__game,P=g.player,T=g.THREE,y=window.__y0??(window.__y0=P.yaw);const s=Math.sin(y),co=Math.cos(y);const w=(x,y,z)=>new T.Vector3(P.pos.x+(-co)*x+s*z,P.pos.y+y,P.pos.z+s*x+co*z);window.__pause=true;window.__dbgCam={p:w(c[0],c[1],c[2]),t:w(c[3],c[4],c[5])};g.camera.fov=50;g.camera.updateProjectionMatrix();},c);
    await fr(1,0.0001);const f=`${OUT}/_${NAME}_${files.length}.jpg`;await shot(f,90);files.push(f);}}
execSync(`python3 -c "import cv2,sys,numpy as np;r=[cv2.imread(x) for x in sys.argv[2:]];cv2.imwrite(sys.argv[1],np.vstack([np.hstack(r[0::2]),np.hstack(r[1::2])]),[1,88])" ${OUT}/${NAME}.jpg ${files.join(' ')}`);for(const f of files)fs.unlinkSync(f);
console.log(logs.slice(0,6).join('\n')||'no errors');await browser.close();process.exit(0);
