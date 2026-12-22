import {script,hints} from './script.js'
const roles=new WeakMap(),clips=new Map(),recent=new Set(),lastOpening=new Map()
function actor(f){
 let h=roles.get(f)
 if(h)return h
 let hash=0
 for(const c of String(f.name||f.id))hash=(31*hash+c.charCodeAt(0))>>>0
 const talker=['peace','wary'].includes(f.ai?.mind?.mood)
 const voice=talker?((hash&1)?4:0):hash%5
 roles.set(f,h={voice,said:new Set(),talker})
 return h
}
export function lineFor(group,f){
 const h=actor(f)
 return script[group]?.[h.voice]
}
export function recording(ac,f,text){
 const h=actor(f),i=hints.indexOf(text)
 const role=i>=0?(h.voice===4?4:0):h.voice
 const key=i>=0?'hint'+i+'v':Object.keys(script).find(k=>script[k][role]===text)
 if(!key)return null
 const url=new URL(key+role+'.mp3',import.meta.url)
 if(!clips.has(url.href)){
  const request=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
    .then(bytes=>ac.decodeAudioData(bytes)).catch(()=>{clips.delete(url.href);return null})
  if(clips.size>=28)clips.delete(clips.keys().next().value)
  clips.set(url.href,request)
 }
 return clips.get(url.href)
}
let lastPlayer,next=0,probe=0,down=false
export function conversation(p,fighters,t,map,busy,run){
 if(p!==lastPlayer||t<probe-1){lastPlayer=p;probe=t;next=t+.25;down=false;recent.clear()}
 if(t<probe||run?.after||run?.over)return
 probe=t+.10
 const rising=down&&!p.ragdoll&&!p.rec
 down=!!(p.ragdoll||p.rec)
 let nearest=null,dist=12
 for(const f of fighters){
  if(f===p||!f.alive||f.dummy||f.undead||f.remote||f.ragdoll||f.rec||f.ai?.target!==p)continue
  const d=f.pos.distanceTo(p.pos)
  if(d<dist){dist=d;nearest=f}
 }
 if(!nearest)return
 const h=actor(nearest)
 if(h.player!==p)Object.assign(h,{player:p,met:false,said:new Set(),close:0,hp:nearest.hp,pHp:p.hp,flee:0,armed:false,distance:dist})
 const hurt=h.hp-nearest.hp>8,hit=h.pHp-p.hp>8
 h.hp=nearest.hp;h.pHp=p.hp
 const armed=!!p.sword&&p.sword.def?.kind!=='fist'
 const dropped=h.armed&&!armed
 h.armed=armed
 const held=p.fists?.L?.grab?.B===nearest||p.fists?.R?.grab?.B===nearest||p.offG?.grab?.B===nearest
 h.close=held?h.close+.1:0
 const retreat=dist>4&&dist>h.distance+.14
 h.flee=retreat?h.flee+.1:0
 h.distance=dist
 if(down||busy||t<next)return
 const site=map==='county'?'village':map
 let opening=script[site]?site:'greet'
 if(site==='arena'&&lastOpening.get(h.voice)==='arena')opening='greet'
 if(run?.mode==='duel'&&run.round>1&&nearest.entrant===run.b){
  opening=run.sb>run.sa?'leading':run.sb<run.sa?'trailing':'decider'
 }
 // A late arrival should react to the exchange, never announce the map over it.
 const fresh=!h.met&&nearest.hp>=98&&p.hp>=98
 const group=rising?'rise':hurt?(nearest.hp<28?'low':'hurt'):hit?'ahead':dropped&&map!=='tavern'?'empty':h.close>.32?'close':h.flee>.48?'back':fresh?opening:dist>3.5&&t-h.last>14?'wait':null
 h.met=true
 if(!group||h.said.has(group)||recent.has(group))return
 if(fresh)lastOpening.set(h.voice,group)
 h.said.add(group);recent.add(group);h.last=t
 next=t+(fresh?3.5:5.8)
 return [nearest,lineFor(group,nearest),group]
}
