const labels=['Free guard','Half-sword','High guard','Low guard']
export function available(f){
 const s=f.sword,o=f.limbs?.[f.mainArm==='L'?'armR':'armL']
 return s?.def.kind==='blade'&&!s.def.improv&&s.len>=.6&&!s.free&&!s.stuck&&
 !f.rev&&!(f.revW>.05)&&!f.ragdoll&&!f.climb&&!f.rec&&!f.spare&&!f.lamp&&
 !f.offG?.grab&&!f.gTog&&!o?.sev&&!o?.dead&&!f.throwHold&&!(f.throwT>=0)
}
export function change(f){
 if(!available(f))return 'No free stance'
 const s=f.sword
 f.guardMode=f.guardItem===s?((f.guardMode||0)+1)%4:1
 f.guardItem=s
 return labels[f.guardMode]
}
export function stance(f,dt){
 if(f.guardItem!==f.sword||!available(f)){
  f.guardItem=null;f.guardMode=0
 }
 const mode=f.guardMode||0
 const height=mode===2?1:mode===3?-1:0
 // Holding the mouse still keeps the selected guard. The original
 // committed-motion blend controls departure from it.
 const drive=f.thrust?1:f.commit?Math.min(1,f._cmK??f.duel?.strokeLoad??0):0
 const engaged=drive>.08
 const goal=height*(1-.86*drive)
 f.guardHeight=(f.guardHeight||0)+(goal-(f.guardHeight||0))*(1-Math.exp(-dt*(engaged?12:9)))
 if(Math.abs(f.guardHeight)<.001)f.guardHeight=0
 if(mode===1&&f.thrust&&!f.wasPoint)f.manualPoint=0
 f.wasPoint=f.thrust
 f.manualPoint=f.thrust?(f.manualPoint||0)+dt:0
 return mode===1
}
export function reaction(m,mode,n,amount){
 if(!m||!m.grounded||amount<=0)return
 const w=Math.min(1,amount/29)
 if(mode==='thrust'||mode==='poke'){
  m.compress=Math.min(1,m.compress+.49*w)
  m.ribs.v.x+=n.x*w*.27;m.ribs.v.z+=n.z*w*.27
 }else if(mode==='cut'){
  const across=n.x*m.side.x+n.z*m.side.z
  m.spin=Math.max(-5,Math.min(5,m.spin+across*w*1.9))
  m.slide=Math.max(-1,Math.min(1,m.slide+across*w*.48))
 }
}
