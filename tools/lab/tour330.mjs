// what the player sees: own camera, a few moments into a match. RUNS=[[mode,map,seconds],...] OUT dir, TAG
import {boot} from './harness.mjs';import fs from 'fs';
const OUT=process.env.OUT||'tour';fs.mkdirSync(OUT,{recursive:true});const TAG=process.env.TAG||'t';
const RUNS=JSON.parse(process.env.RUNS||'[["duel","arena",2]]');
const {browser,page,logs,fr,tick,start,shot}=await boot({W:+(process.env.W||1280),HH:+(process.env.H||720),query:'?x'+(process.env.Q||'')});
for(const [mode,map,s] of RUNS){const t0=Date.now();
  await start(mode,map);await fr(2,1/30);await tick(220,1/60);await new Promise(r=>setTimeout(r,+(process.env.WAIT||5000)));
  await page.evaluate(()=>{const P=window.__game.player;P.hp=100;const d=P.damage;P.damage=()=>0;window.__game.fighters.forEach(f=>{if(f!==P&&f.ai)f.ai.skill=.2;});});await tick(Math.round(s*60),1/60);await fr(3,1/60);await shot(`${OUT}/${TAG}_${mode}_${map}.jpg`,92);
  const st=await page.evaluate(()=>{const r=window.__game.renderer.info;return {tri:r.render.triangles,calls:r.render.calls,prog:r.programs.length,alive:window.__game.player.alive};});
  console.log(mode,map,JSON.stringify(st),(Date.now()-t0)/1000|0,'s');}
console.log(logs.slice(0,8).join('\n')||'no errors');await browser.close();process.exit(0);
