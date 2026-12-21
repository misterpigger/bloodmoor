// the player's guard with each weapon from behind and in front, from game-like cameras. WEPS=arming,long,... OUT NAME; AIM=x,y
import {boot} from './harness.mjs';import fs from 'fs';import {execSync} from 'child_process';
const OUT=process.env.OUT||'guard',NAME=process.env.NAME||'g';fs.mkdirSync(OUT,{recursive:true});const W=(process.env.WEPS||'arming,longsword,axe,mace').split(',');const AIMS=(process.env.AIM||'0.1,0.05').split(';').map(a=>a.split(',').map(Number));
const {browser,page,logs,fr,tick,start,shot}=await boot({W:480,HH:560,query:'?nohud'+(process.env.Q||'')});
await start('yard','arena');await tick(60);const id=await page.evaluate(()=>Object.keys(window.__game.WEAPONS||{}));if(process.env.LIST)console.log(id.join(' '));
await page.evaluate(()=>{const g=window.__game,P=g.player;for(const el of document.querySelectorAll('body > *:not(canvas)'))if(!el.querySelector('canvas'))el.style.display='none';for(const f of g.fighters)if(f!==P)f.root.visible=false;window.__relook(P,Object.assign({},P.look,{b:0,o:1,ft:1}));});
await new Promise(r=>setTimeout(r,3000));const files=[];
for(const w of W)for(const a of AIMS){
  const info=await page.evaluate(async([w,a])=>{const g=window.__game,P=g.player;window.__pause=false;window.__dbgCam=null;const s=g.testLoot(w,P.pos.x,P.pos.z);const it=s&&s.sword||s;P.pickUp&&it&&P.pickUp(it.sword?it:s);
    for(let i=0;i<200;i++){P.ctrl.x+=(a[0]-P.ctrl.x)*.1;P.ctrl.y+=(a[1]-P.ctrl.y)*.1;P.ctrl.z=.46;if(g.input){g.input.locked=true;}P.combT=0;g.logic(1/60);}
    const T=g.THREE,B=P.bones,p=n=>{const v=new T.Vector3();B[n].getWorldPosition(v);return v;};const r=new T.Vector3(-Math.cos(P.yaw),0,Math.sin(P.yaw)),f=new T.Vector3(Math.sin(P.yaw),0,Math.cos(P.yaw));const L=v=>[v.dot(r),v.y,v.dot(f)].map(x=>+x.toFixed(2));
    const c=p('Spine2');const o={};for(const k of ['RightArm','RightForeArm','RightHand','LeftArm','LeftForeArm','LeftHand'])o[k]=L(p(k).sub(c));o.w=P.sword.def.id;return o;},[w,a]);
  console.log(JSON.stringify(info));
  for(const [i,c] of [[0,[.5,1.75,-1.9,0,1.15,.3]],[1,[-1.0,1.5,2.0,0,1.15,0]]]){await page.evaluate(c=>{const g=window.__game,P=g.player,T=g.THREE;const s=Math.sin(P.yaw),co=Math.cos(P.yaw);const w=(x,y,z)=>new T.Vector3(P.pos.x+(-co)*x+s*z,P.pos.y+y,P.pos.z+s*x+co*z);window.__pause=true;window.__dbgCam={p:w(c[0],c[1],c[2]),t:w(c[3],c[4],c[5])};g.camera.fov=48;g.camera.updateProjectionMatrix();},c);
    await fr(2);const f=`${OUT}/_${NAME}_${files.length}.jpg`;await shot(f,92);files.push(f);}
}
execSync(`python3 -c "import cv2,sys,numpy as np;f=sys.argv[2:];r=[cv2.imread(x) for x in f];cv2.imwrite(sys.argv[1],np.vstack([np.hstack(r[0::2]),np.hstack(r[1::2])]),[1,90])" ${OUT}/${NAME}.jpg ${files.join(' ')}`);for(const f of files)fs.unlinkSync(f);
console.log(logs.slice(0,6).join('\n')||'no errors');await browser.close();process.exit(0);
