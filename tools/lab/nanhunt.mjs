// first step at which any number of a fighter or weapon goes bad. MODE MAP SECS N
import {boot} from './harness.mjs';
for(let k=0;k<+(process.env.N||3);k++){process.env.SEED=String(+(process.env.S0||1)+k);
const {browser,page,start}=await boot({W:320,HH:200,render:false});await start(process.env.MODE||'team',process.env.MAP||'breach',{pause:true});await page.evaluate(async()=>{const g=window.__game;for(let i=0;i<300&&!g.PRW;i++){await new Promise(r=>setTimeout(r,30));g.logic(1/60);}});
page.on('console',m=>{if(m.text().startsWith('BAD'))console.log(m.text());});
const r=await page.evaluate(S=>{const g=window.__game,bad=v=>v&&!Number.isFinite(v.x+v.y+v.z);const last={};
 for(let i=0;i<S*60;i++){g.logic(1/60);for(const f of g.fighters){const n=f.entrant?.name||f.id,q=[];if(bad(f.pos))q.push('pos');if(bad(f.vel))q.push('vel');const s=f.sword;if(s)for(const k of ['H','T','Hv','Tp','Hp'])if(bad(s[k]))q.push('s.'+k);
   if(q.length){const badf=(o,p,d,out,seen)=>{if(!o||typeof o!=='object'||d>3||seen.has(o)||o.isObject3D||o.isMaterial||o.isBufferGeometry)return;seen.add(o);for(const k in o){const v=o[k];if(typeof v==='number'){if(v!==v)out.push(p+k);}else if(k!=='f'&&k!=='owner'&&k!=='model'&&k!=='bones')badf(v,p+k+'.',d+1,out,seen);}};const o=[];badf(f,'',0,o,new Set());console.warn('BAD '+o.slice(0,60).join(' '));}
   if(q.length)return JSON.stringify({i,n,q,alive:f.alive,rag:!!f.ragdoll,wep:s&&s.def.id,before:last[n],now:{stag:f.stagger,sv:s&&s.stuck?1:0}});
   last[n]={al:f.alive,rag:!!f.ragdoll,wep:s&&s.def.id,pos:f.pos.toArray(),H:s&&s.H.toArray(),T:s&&s.T.toArray(),Hv:s&&s.Hv.toArray(),Tp:s&&s.Tp.toArray(),stuck:!!(s&&s.stuck),y:f.yaw,held:s?.owner===f};}}return 'clean';},+(process.env.SECS||25));
console.log(process.env.SEED,r);await browser.close();}
process.exit(0);
