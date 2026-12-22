// what each man wears on his feet. MODE MAP
import {boot} from './harness.mjs';
const {page,start,tick}=await boot({render:false});await start(process.env.MODE||'team',process.env.MAP||'village');await tick(300);await new Promise(r=>setTimeout(r,4000));
console.log(await page.evaluate(()=>window.__game.fighters.map(f=>{const n=[];f.model.traverse(o=>{if(o.isMesh&&/shoe|boot/i.test(o.name+(o.userData.mhKind||'')))n.push(o.name+(o.visible?'':'(hid)'));});const b=[];f.model.traverse(o=>{if(/^MH_Body/.test(o.name)&&o.material.userData?.HU)b.push(o.material.userData.HU.uCov?.value);});return [f.entrant?.name,'ft',f.look.ft,'o',f.look.o,'b',f.look.b,n.join(','),b.join()].join(' ');}).join('\n')));process.exit(0);
