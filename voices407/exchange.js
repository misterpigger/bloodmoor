import {takes} from './boutTakes.js'
export {lineFor} from '../voices397/dialogue.js'
import {recording as story} from '../voices397/dialogue.js'
const files=new Map(Object.values(takes).flat()),cache=new Map(),roles=new WeakMap(),memory=new WeakMap(),said=new Map()
let cursor=Date.now()%4,probe=0,next=0,match
function role(f){
 const id=f.entrant||f
 if(!roles.has(id))roles.set(id,cursor++%4)
 return roles.get(id)
}
function cutSilence(ac,buf){
 // Preserve intake of breath and leave a little room after the last consonant.
 const samples=buf.getChannelData(0),rate=buf.sampleRate
 let a=0,b=samples.length
 while(a<b&&Math.abs(samples[a])<.005)a++
 while(b>a&&Math.abs(samples[b-1])<.005)b--
 a=Math.max(0,a-Math.round(.047*rate))
 b=Math.min(samples.length,b+Math.round(.122*rate))
 if(b-a<.3*rate||a===0&&b===samples.length)return buf
 const out=ac.createBuffer(buf.numberOfChannels,b-a,rate)
 for(let i=0;i<buf.numberOfChannels;i++)out.copyToChannel(buf.getChannelData(i).subarray(a,b),i)
 return out
}
export function recording(ac,f,text){
 const stem=files.get(text)
 if(!stem)return story(ac,f,text)
 const file='../voices332/'+stem+'-'+role(f)+'.mp3'
 if(!cache.has(file)){
  if(cache.size>=20)cache.delete(cache.keys().next().value)
  cache.set(file,fetch(new URL(file,import.meta.url)).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
   .then(b=>ac.decodeAudioData(b)).then(b=>cutSilence(ac,b)).catch(()=>{cache.delete(file);return null}))
 }
 return cache.get(file)
}
const armed=f=>!!f.sword&&f.sword.def.kind!=='fist'
const hurt=(f,k)=>Math.max(f.limbF(k+'L'),f.limbF(k+'R'))
export function conversation(p,actors,t,map,busy,run){
 if(run!==match||t<probe-.5){probe=t;next=t+.25;if(run!==match)said.clear();match=run}
 if(t<probe||run?.over||run?.after)return
 probe=t+.065
 let f,d=8
 for(const a of actors){
  if(a===p||!a.alive||a.dummy||a.remote||a.undead||a.ragdoll||a.rec||a.ai?.target!==p)continue
  const gap=a.pos.distanceTo(p.pos)
  if(gap<d){f=a;d=gap}
 }
 if(!f)return
 const down=!!(p.ragdoll||p.rec),weapon=armed(p),their=armed(f),leg=hurt(f,'leg'),arm=hurt(f,'arm')
 const bind=f.duel?.bindTime||0
 let h=memory.get(f)
 if(!h||h.p!==p||t-h.t>1){
  h={p,t,d,down,weapon,their,leg,arm,hp:f.hp,player:p.hp,bind,guard:0,back:0,hold:0,press:0,wind:f.stamina,breath:p.stamina,taunt:-99,first:t}
  memory.set(f,h)
 }
 const dt=t-h.t,held=[p.fists?.L,p.fists?.R,p.offG].some(a=>a?.grab?.B===f)
 const wound=h.hp-f.hp,scored=h.player-p.hp,parry=f.soundParry>h.t&&f.parried===p
 h.hold=held?h.hold+dt:0
 h.guard=d<3&&p.guardW?.()>.55&&!p.commit?h.guard+dt:0
 h.back=d>2.6&&d>h.d+.018&&p.vel?.dot(f.pos.clone().sub(p.pos))<-.6?h.back+dt:0
 h.press=bind>h.bind?h.press+bind-h.bind:0
 h.close=d<.94&&!held?h.close+dt:0
 let cue
 if(h.their&&!their)cue='lost'
 else if(h.weapon&&!weapon&&their)cue='disarmed'
 else if(leg-h.leg>.18)cue='leg'
 else if(arm-h.arm>.18)cue='hand'
 else if(wound>5&&f.lastHitBy===p)cue=t-h.taunt<5?'answer':h.wounded?'second':'hit'
 else if(scored>6&&p.lastHitBy===f)cue='scored'
 else if(h.hold>.32&&h.hold-dt<=.32)cue='clinch'
 else if(h.down&&!down)cue='rise'
 else if(h.wind>=21&&f.stamina<21)cue='winded'
 else if(h.breath>=17&&p.stamina<17&&f.stamina>45)cue='tired'
 else if(h.press>.18){h.press=-1;cue='bind'}
 else if(parry)cue=h.turned?'parry':'counter'
 else if(h.close>.85&&h.close-dt<=.85)cue='press'
 else if(h.guard>2.3)cue='guard'
 else if(h.back>.65)cue='back'
 else if(run?.mode==='duel'&&!h.met&&t-h.first>.29&&t-h.first<1.6&&d>2.9&&p.hp>=98&&f.hp>=98){
  h.met=true
  const a=f.entrant===run.a,us=a?run.sa:run.sb,them=a?run.sb:run.sa
  if(us||them)cue=us===them?'decider':us>them?'leading':'revenge'
  else if(map==='tavern')cue='tavern'
  else if(!weapon&&!their)cue='fists'
  else if(weapon&&their)cue=p.sword.def.kind==='blade'&&f.sword.def.kind==='blade'?'opening':'armed'
 }
 if(!cue&&map==='tavern'&&t-h.first<1.6&&!h.met&&d>2.8&&t-h.first>.35){h.met=true;cue='tavern'}
 Object.assign(h,{t,d,weapon,their,down,leg,arm,bind,hp:f.hp,player:p.hp,wind:f.stamina,breath:p.stamina})
 if(!cue||down||busy||t<next&&cue!=='answer'||f.hp<=0||f.stamina<12&&['back','guard','tired','counter'].includes(cue))return
 /* either line of the pair, the one not heard lately */
 const heard=i=>said.get(takes[cue][i][0])??-1,voice=heard(0)===heard(1)?probe*1000%2|0:heard(0)<heard(1)?0:1
 if(cue==='opening'&&(said.get(takes.opening[voice][0])??-1)>t)cue='wager'
 const text=takes[cue][voice][0]
 if((said.get(text)??-1)>t)return
 if(cue==='counter'||cue==='parry')h.turned=cue==='counter'
 if(cue==='hit'||cue==='second')h.wounded=cue==='hit'
 said.set(text,t+44)
 if(['counter','guard','back','tired','scored','leading','opening'].includes(cue))h.taunt=t
 else h.taunt=-99
 next=t+(cue==='answer'?6:4.6)
 return [f,text,cue]
}
