import {boot} from './harness.mjs';
const {browser,page,fr,shot}=await boot({W:900,HH:560,query:process.env.Q||''});
await fr(3,1/30);
await page.evaluate(()=>{for(const id of ['menu','card'])document.getElementById(id)?.classList.add('hide');});
const T=JSON.parse(process.env.T||'{"a":"","ao":"g.composer.passes.forEach(p=>{if(p.uniforms&&p.uniforms.uZ)p.enabled=false})"}');
for(const [k,s] of Object.entries(T)){const r=await page.evaluate(s=>{const g=window.__game;return String(eval(s))},s);console.log(k,r.slice(0,300));await fr(1,1/60);await shot((process.env.OUT||'dots')+'_'+k+'.jpg',90);}
await browser.close();process.exit(0);
