// how far each elbow stands out sideways past its shoulder, and the wrists' bend, through guard places and cuts (player alone). Q, WEP
import {boot} from './harness.mjs';
const {browser,page,logs,start}=await boot({W:320,HH:200,render:false,query:'?nohud'+(process.env.Q||'')});await start('duel','arena');
console.log((process.env.Q||'default').padEnd(30),process.env.WEP||'longsword',JSON.stringify(await page.evaluate(w=>{const g=window.__game,T=g.THREE,P=g.player,input=g.input;for(let k=0;k<230;k++)g.logic(1/60);for(const f of g.fighters)if(f!==P){f.think=()=>{};f.pos.x+=40;}
  if(P.sword.def.id!==w){g.spawnWeaponLoot(g.WEAPONS[w],P.pos.x,P.pos.z);g.pickUp(P,g.loot[g.loot.length-1]);}const wp=n=>{const e=P.bones[n].matrixWorld.elements;return new T.Vector3(e[12],e[13],e[14]);};
  const pts=[[.86,.14],[.18,.72],[.14,.14],[.8,.74],[.5,.06],[.5,.8],[.2,.45],[.82,.45],[.5,.45]];const R={outL:[],outR:[],wrL:[],wrR:[],gapL:[]};
  for(let k=0;k<pts.length*2;k++){const a=pts[k%pts.length],b=pts[(k+1)%pts.length];for(let i=0;i<50;i++){const u=Math.min(1,i/13);input.locked=false;P.stamina=100;P.ctrl.z=.46;input.lmb=k%2===0;input.mx=a[0]+(b[0]-a[0])*u;input.my=a[1]+(b[1]-a[1])*u;g.logic(1/60);g.scene.updateMatrixWorld(true);
    const r=wp('RightArm').sub(wp('LeftArm')).setY(0).normalize();const L=wp('LeftArm').sub(wp('LeftForeArm')).dot(r),Rr=wp('RightForeArm').sub(wp('RightArm')).dot(r);R.outL.push(L);R.outR.push(Rr);
    for(const s of ['Left','Right']){const fa=wp(s+'Hand').sub(wp(s+'ForeArm')).normalize(),h=wp(s+'HandMiddle1').sub(wp(s+'Hand')).normalize();R[s==='Left'?'wrL':'wrR'].push(fa.angleTo(h)*57.3);}
    const s=P.sword;R.gapL.push(wp('LeftHandMiddle1').distanceTo(s.H.clone().addScaledVector(s.axis,s.def.grip2||0)));}}
  const pc=(a,p)=>{a=[...a].sort((x,y)=>x-y);return +a[Math.floor(p*(a.length-1))].toFixed(2);};const o={};for(const k in R)o[k]=[pc(R[k],.5),pc(R[k],.9),pc(R[k],.99)];return o;},process.env.WEP||'longsword')));
console.log(logs.slice(0,3).join('\n'));await browser.close();process.exit(0);
