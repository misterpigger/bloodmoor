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
// Exact critically damped response. A reversal keeps the velocity already
// present in the shoulders, including when a new request interrupts a return.
function track(f,k,v,target,rate,dt){
 const x=(f[k]||0)-target, speed=f[v]||0, b=speed+rate*x
 const decay=Math.exp(-rate*dt)
 f[k]=target+(x+b*dt)*decay
 f[v]=(speed-rate*b*dt)*decay
 if(Math.abs(f[k]-target)<.0006&&Math.abs(f[v])<.018){f[k]=target;f[v]=0}
}
export function stance(f,dt){
 const m=f.duel
 if(f.guardItem!==f.sword||!available(f)){
  f.guardItem=null;f.guardMode=0
 }
 const wanted=f.guardMode||0
 if(!m)return false
 if(m.item!==f.sword){
   m.item=f.sword;m.poseMode=m.pending=m.delay=0
   f.guardHeight=f.guardRate=f._hfW=f.manualPoint=f.pointRate=0
 }
 if(m.pending!==wanted){m.pending=wanted;m.delay=0}
 const drive=f.thrust?1:f.commit?Math.min(1,f._cmK??m.strokeLoad??0):0
 // Keep aim live. Only the supporting hand waits through recoil or the
 // fastest part of a swing. Coalesce taps rather than queuing old poses.
 if(m.poseMode!==wanted){
   const busy=f.commit&&drive>.35||m.contactLoad>.13||f.stagger>.15
   m.delay+=dt
   if(!busy||m.delay>=.115||!f.guardItem)m.poseMode=wanted
 }
 const mode=m.poseMode
 const height=mode===2?1:mode===3?-1:0
 track(f,'guardHeight','guardRate',height*(1-.86*drive),drive>.08?27:19,dt)
 track(f,'manualPoint','pointRate',f.thrust?1:0,f.thrust?29:19,dt)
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
