// triangles and time of a rendered frame, and what draws most. MODE MAP
import {boot} from './harness.mjs';
const {page,start,tick}=await boot({W:480,HH:270});await start(process.env.MODE||'team',process.env.MAP||'road');await tick(60);
const r=await page.evaluate(()=>{const g=window.__game,R=g.renderer;const T=[];g.scene.traverseVisible(o=>{if(!o.isMesh&&!o.isInstancedMesh)return;const G=o.geometry,n=(G.index?G.index.count:G.attributes.position?.count||0)/3*(o.isInstancedMesh?o.count:1);T.push([o.name||o.material?.name||o.type,o.material?.userData?.k||'',Math.round(n),o.castShadow?1:0,o.isInstancedMesh?o.count:0]);});T.sort((a,b)=>b[2]-a[2]);
 R.info.autoReset=false;R.info.reset();const t=performance.now();window.__inManual=1;window.__frameFn(performance.now());window.__inManual=0;R.getContext().finish();return {ms:performance.now()-t,tri:R.info.render.triangles,calls:R.info.render.calls,sum:T.reduce((a,b)=>a+b[2],0),T:T.slice(0,25)};});
console.log(r.ms|0,'ms tri',r.tri,'calls',r.calls,'scene tris',r.sum);for(const t of r.T)console.log(t.join(' '));process.exit(0);
