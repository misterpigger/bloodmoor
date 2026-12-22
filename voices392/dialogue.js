import {groups,lines} from './lines.js'
// Keep voice choices independent of the simulation's random stream.
let seed=Date.now()>>>0
function pick(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
const recent=new Map(), memory=new WeakMap(), clips=new Map()
function actor(f){
 let h=memory.get(f)
 if(!h){
  let key=0
  for(const c of String(f.name||f.id))key=(Math.imul(31,key)+c.charCodeAt(0))>>>0
  memory.set(f,h={voice:key%5,rate:.906+((key>>>4)%12)*.013,hp:f.hp,close:0,met:false})
 }
 return h
}
export function lineFor(group){
 const options=groups[group].filter(i=>i!==recent.get(group))
 const id=options[pick(options.length)]
 recent.set(group,id)
 return lines[id]
}
export function recording(ac,f,text){
 const i=lines.indexOf(text)
 if(i<0)return null
 const h=actor(f),url=new URL(h.voice+'-'+i+'.mp3',import.meta.url)
 if(!clips.has(url.href)){
  const request=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
    .then(bytes=>ac.decodeAudioData(bytes)).catch(()=>{clips.delete(url.href);return null})
  if(clips.size>=32)clips.delete(clips.keys().next().value)
  clips.set(url.href,request)
 }
 return {buffer:clips.get(url.href),rate:h.rate}
}
let round=0,lastPlayer,next=0,probe=0,down=false
export function conversation(p,fighters,t,map,busy){
 if(p!==lastPlayer||t<probe-1){round++;lastPlayer=p;probe=t;next=t+.25;down=false}
 if(t<probe)return
 probe=t+.12
 const rising=down&&!p.ragdoll&&!p.rec
 down=!!(p.ragdoll||p.rec)
 let nearest=null,dist=13
 for(const f of fighters){
  if(f===p||!f.alive||f.dummy||f.undead||f.remote||f.ragdoll||f.rec||f.ai?.target!==p)continue
  const d=f.pos.distanceTo(p.pos)
  if(d<dist){dist=d;nearest=f}
 }
 if(!nearest)return
 const h=actor(nearest)
 if(h.round!==round){h.round=round;h.met=false;h.close=0;h.hp=nearest.hp;h.pHp=p.hp}
 const hurt=h.hp-nearest.hp>6,hit=h.pHp-p.hp>7
 h.hp=nearest.hp;h.pHp=p.hp
 const armed=!!p.sword&&p.sword.def?.kind!=='fist'
 const dropped=h.armed&&!armed
 h.armed=armed
 const held=p.fists?.L?.grab?.B===nearest||p.fists?.R?.grab?.B===nearest||p.offG?.grab?.B===nearest
 h.close=held?h.close+.12:0
 const retreat=dist>4&&dist>(h.distance??dist)+.18
 h.flee=retreat?(h.flee||0)+.12:0
 h.distance=dist
 if(down||busy||t<next)return
 // Match the opening to the location. A fighter only calls a
 // retreat after sustained movement away, and a hold requires a grip.
 const site=map==='county'?'village':map
 const opening=groups[site]&&(site!=='arena'||pick(4)!==0)?site:'greet'
 const group=!h.met?opening:rising?'rise':hurt?(nearest.hp<28?'low':'hurt'):hit?'ahead':dropped&&map!=='tavern'?'empty':h.close>.32?'close':h.flee>.48?'back':dist>3.5&&t-h.last>13?'wait':null
 if(!group)return
 h.met=true;h.last=t;next=t+5.5+pick(4)
 return [nearest,lineFor(group)]
}
