// close view of every man's feet in a match, a few seconds in
import {boot} from './harness.mjs';import fs from 'fs';
const OUT=process.env.OUT||'feet';fs.mkdirSync(OUT,{recursive:true});
const {page,start,tick,fr,shot}=await boot({W:300,HH:260,query:'?nohud'});await start(process.env.MODE||'team',process.env.MAP||'village');await fr(2,1/30);await tick(220);await new Promise(r=>setTimeout(r,3000));await tick(60);
const n=await page.evaluate(()=>window.__game.fighters.length);
for(let i=0;i<Math.min(n,8);i++){console.log(await page.evaluate(i=>{const f=window.__game.fighters[i],p=f.bones.LeftFoot.getWorldPosition(f.pos.clone()),d=f.yaw;window.__dbgCam={p:p.clone().add(f.pos.clone().set(Math.sin(d+.7)*.9,.5,Math.cos(d+.7)*.9)),t:p};return JSON.stringify([f.look.ft,f.look.o,f.look.b,window.__dbgCam]);},i));await fr(1,1/600);await shot(`${OUT}/f${i}.jpg`);}
process.exit(0);
