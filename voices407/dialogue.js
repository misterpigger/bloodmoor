// The installed cast remains available while a voice pack is incomplete.
import {takes} from './takes.js'
import {lineFor as priorLine,recording as priorRecording,captions} from '../voices397/dialogue.js'
export {priorLine as lineFor}
const clips=new Map(),roles=new WeakMap(),states=new WeakMap(),played=new Map()
let next=0,probe=0,index=Math.floor(Math.random()*6),lastRun
const oldCast=[
 {opening:'lord',hit:'touch',decider:'have',rise:'again'},
 {opening:'challenge',back:'keep',tavern:'quarrel'},
 {decider:'third',rise:'nay'},
 {opening:'avoid',bind:'labour',raid:'alarm',decider:'last'},
 {opening:'words',disarmed:'yield',back:'turn',rise:'face'},
 {opening:'name',tavern:'pays',clinch:'fist',decider:'defy'}
]
function role(f){
 const who=f.entrant||f
 if(!roles.has(who))roles.set(who,index++)
 return roles.get(who)
}
function phrase(f,cue){
 const r=role(f),clip=takes[cue]?.[r%2]
 if(clip)return clip[0]
 const old=oldCast[r%oldCast.length]
 const id=old[cue]
 return captions[id]
}
export function recording(ac,f,text){
 const clip=Object.values(takes).flat().find(x=>x[0]===text)
 if(!clip)return priorRecording(ac,f,text)
 const name=clip[1]
 if(!clips.has(name)){
   if(clips.size>=20)clips.delete(clips.keys().next().value)
   clips.set(name,fetch(new URL(name,import.meta.url)).then(r=>{
     if(!r.ok)throw Error('missing voice')
     return r.arrayBuffer()
   }).then(b=>ac.decodeAudioData(b)).catch(()=>{clips.delete(name);return null}))
 }
 return clips.get(name)
}
export function conversation(p,actors,t,map,busy,run){
 if(lastRun!==run||t<probe-1){next=t+.2;probe=t;played.clear();lastRun=run}
 if(t<probe||run?.over||run?.after)return
 probe=t+.1
 let f=null,d=10
 for(const a of actors){
  if(a===p||!a.alive||a.dummy||a.undead||a.remote||a.ragdoll||a.rec||a.ai?.target!==p)continue
  const gap=a.pos.distanceTo(p.pos)
  if(gap<d){d=gap;f=a}
 }
 if(!f)return
 const who=f.entrant||f
 if(!roles.has(who)&&!takes.opening){
  if(map==='tavern')roles.set(who,index++%2?1:5)
  if(map==='raid')roles.set(who,3)
 }
 const armed=!!p.sword&&p.sword.def.kind!=='fist',down=!!(p.ragdoll||p.rec)
 const leg=Math.max(f.limbF('legL'),f.limbF('legR')),arm=Math.max(f.limbF('armL'),f.limbF('armR'))
 const held=[p.fists?.L,p.fists?.R,p.offG].some(h=>h?.grab?.B===f)
 let h=states.get(f)
 if(!h||h.player!==p){
  h={player:p,first:t,armed,down,leg,arm,hp:f.hp,stamina:f.stamina,d,back:0,hold:0,bind:f.duel?.bindTime||0}
  states.set(f,h)
 }
 const bind=f.duel?.bindTime||0
 h.hold=held?h.hold+.1:0
 h.back=d>3&&d>h.d+.12?h.back+.1:0
 let cue
 if(!f.mainArm&&h.hadArm)cue='yield'
 else if(h.armed&&!armed&&map!=='tavern')cue='disarmed'
 else if(h.down&&!down)cue='rise'
 else if(h.hold>=.3&&h.hold<.4)cue='clinch'
 else if(leg-h.leg>.17)cue='leg'
 else if(arm-h.arm>.17)cue='hand'
 else if(h.hp-f.hp>8)cue='hit'
 else if(f.stamina<20&&h.stamina>=20)cue='winded'
 else if(bind-h.bind>.04&&d<2)cue='bind'
 else if(h.back>.3)cue='back'
 else if(!h.met&&t-h.first<1.2&&f.hp>=98&&p.hp>=98){
   cue=run?.mode==='duel'&&run.sa===1&&run.sb===1?'decider':map==='colosseum'?'arena':map==='arena'?'yard':map
   if(!phrase(f,cue))cue='opening'
   if(!phrase(f,cue))h.met=true
 }
 Object.assign(h,{armed,down,leg,arm,hp:f.hp,d,bind,stamina:f.stamina,hadArm:!!f.mainArm})
 if(down||busy||t<next||!cue)return
 h.met=true
 const text=phrase(f,cue)
 if(!text||t<(played.get(text)??-1))return
 played.set(text,t+36);next=t+5.3
 return [f,text,cue]
}
