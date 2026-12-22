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
  memory.set(f,h={voice:key%2,rate:.92+(key%9)*.012,hp:f.hp,close:0,met:false})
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
  clips.set(url.href,request)
 }
 return {buffer:clips.get(url.href),rate:h.rate}
}
let round=0,lastPlayer,next=0,probe=0,down=false
export function conversation(p,fighters,t,bar,busy){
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
 h.close=dist<1.32?h.close+.12:0
 if(down||busy||t<next)return
 const group=!h.met?(bar?'bar':'greet'):rising?'rise':hurt?(nearest.hp<28?'low':'hurt'):hit?'ahead':h.close>.65?'close':dist>3.5&&t-h.last>13?'wait':null
 if(!group)return
 h.met=true;h.last=t;next=t+5.5+pick(4)
 return [nearest,lineFor(group)]
}
