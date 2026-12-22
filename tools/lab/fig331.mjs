// contact sheet of fighters: LOOKS json list of look patches, CAMS (relative to the player: x right, y up, z forward; [px,py,pz,tx,ty,tz,fov]), ARM armour ids, OUT file.jpg
import {boot} from './harness.mjs';import fs from 'fs';import {execSync} from 'child_process';
const OUT=process.env.OUT||'fig.jpg',D=OUT.replace(/\.jpg$/,'')+'_p';fs.mkdirSync(D,{recursive:true});
const LOOKS=JSON.parse(process.env.LOOKS||'[{"b":0,"o":1,"ft":1,"h":4,"bd":3}]'),W=+(process.env.W||640),H=+(process.env.H||760);
const CAMS=JSON.parse(process.env.CAMS||'[[0.2,1.66,0.95,0,1.6,0,34],[-0.75,1.7,-0.75,0,1.6,0,34],[0.9,1.4,2.3,0,0.95,0,40],[-0.9,1.6,-2.3,0,0.95,0,40]]');
const {browser,page,logs,fr,tick,start,shot}=await boot({W,HH:H,query:'?nohud'+(process.env.Q||'')});
await start(process.env.MODE||'yard',process.env.MAP||'arena');await page.addStyleTag({content:"#yard,.yard,#rdy,body>div:not(#game):not(#app){display:none!important}"});
await tick(100,1/60);let n=0;const f=[];
for(const L of LOOKS){
  await page.evaluate(async([L,arm])=>{const g=window.__game,P=g.player;for(const f of g.fighters)if(f!==P&&f.root)f.root.visible=false;
    window.__relook(P,Object.assign({},P.look,{bl:0,ft:1},L));if(P.sword&&P.sword.mesh)P.sword.mesh.visible=!!window.__keepW;for(const id of (L.arm||arm))P.equip(g.ARMOR[id]);},[L,process.env.ARM?process.env.ARM.split(','):[]]);
  if(process.env.PRE)await page.evaluate(s=>{const g=window.__game,P=g.player;new Function('g','P',s)(g,P);},process.env.PRE);
  await new Promise(r=>setTimeout(r,2000));await tick(40,1/60);
  for(const c of CAMS){await page.evaluate(c=>{const g=window.__game,P=g.player,T=g.THREE;const s=Math.sin(P.yaw),co=Math.cos(P.yaw);const w=(x,y,z)=>new T.Vector3(P.pos.x+(-co)*x+s*z,P.pos.y+y,P.pos.z+s*x+co*z);
      window.__pause=true;window.__dbgCam={p:w(c[0],c[1],c[2]),t:w(c[3],c[4],c[5])};g.camera.fov=c[6]||40;g.camera.updateProjectionMatrix();},c);
    await fr(2,1/60);await shot(`${D}/${n}.jpg`,93);f.push(`${D}/${n}.jpg`);n++;}
  await page.evaluate(()=>{window.__pause=false;window.__dbgCam=null;});}
execSync(`python3 -c "import cv2,sys,numpy as np;c=${CAMS.length};r=[cv2.imread(x) for x in sys.argv[1:]];cv2.imwrite('${OUT}',np.vstack([np.hstack(r[i:i+c]) for i in range(0,len(r),c)]),[1,90])" ${f.join(' ')}`);
console.log(logs.slice(0,8).join('\n')||'no errors');await browser.close();process.exit(0);
