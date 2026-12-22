// a person's duel: the player (this script) walks up, winds up and cuts at the bot, who fights back at full skill. Seconds to win or lose, hits, damage. N rounds
import {boot} from './harness.mjs';
const {page,start}=await boot({W:320,HH:200,render:false,query:'?nohud'});await page.evaluate(k=>{if(k)window.__kit=+k;},process.env.KIT||'');await start('duel',process.env.MAP||'arena',{pause:true});
const r=await page.evaluate(async N=>{const g=window.__game,out=[];for(let i=0;i<200&&!g.PRW;i++){await new Promise(r=>setTimeout(r,30));g.logic(1/60);}
 for(let n=0;n<N;n++){if(n){g.startGame();}for(let i=0;i<230;i++)g.logic(1/60);const P=g.player,B=g.fighters.find(f=>f!==P);let hits=0,dealt=0,took=0,th=0;const d0=B.damage.bind(B),d1=P.damage.bind(P);B.damage=(d,...a)=>{if(d>0){hits++;dealt+=d;}return d0(d,...a);};P.damage=(d,...a)=>{if(d>0){th++;took+=d;}return d1(d,...a);};
  const inp=g.input;let t=0,i=0;const kit=[P.sword.def.id,Object.values(P.armor).filter(Boolean).map(x=>x.def.id).join('+'),'bot',B.sword.def.id,Object.values(B.armor).filter(Boolean).map(x=>x.def.id).join('+')].join(' ');
  for(;i<60*60&&P.alive&&B.alive;i++){const t=i/60;inp.keys={};inp.locked=false;const dx=B.pos.x-P.pos.x,dz=B.pos.z-P.pos.z,d=Math.hypot(dx,dz);let a=Math.atan2(dx,dz)-P.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));P.yaw+=Math.max(-.05,Math.min(.05,a));inp.keys.KeyW=d>1.7;inp.keys.KeyS=d<1.2;
   const ph=t%1.2,s=Math.floor(t/1.2)%3;const A=[[.85,.18,.15,.6],[.15,.18,.85,.6],[.6,.05,.5,.85]][s];if(ph<.5){inp.lmb=false;inp.mx=A[0];inp.my=A[1];}else{const u=Math.min(1,(ph-.5)/.2);inp.lmb=ph<.95;inp.mx=A[0]+(A[2]-A[0])*u;inp.my=A[1]+(A[3]-A[1])*u;}g.logic(1/60);}
  out.push(`${(i/60).toFixed(0)}s ${B.alive?(P.alive?'draw':'LOST'):'won'} hits ${hits} dealt ${dealt.toFixed(0)} (${(dealt/Math.max(1,hits)).toFixed(1)} each) took ${took.toFixed(0)} in ${th} | ${kit}`);inp.lmb=false;inp.keys={};}
 return out.join('\n');},+(process.env.N||4));console.log(r);process.exit(0);
