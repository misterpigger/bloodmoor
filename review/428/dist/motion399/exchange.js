// One short decision per encounter. A touch may last many physics ticks.
// Sample the direction once, then let the other fighter change the outcome.
export function readExchange(f,t,d,desired,now){
 const a=f.ai,m=f.duel
 let e=a.exchange
 if(!m||!t?.duel||!f.sword||f.sword.def.kind==='fist'||f.sword.stuck||
    f.wrestler||f.grabMode||f.offG?.grab||m.check||m.heldUntil>0||
    !m.grounded||f.rec||t.rec||t.ragdoll||!t.alive||t.downed||!f.alive||
    f.stagger>.12||f.kickT>=0||d>Math.min(2.42,desired+.65)){
   a.exchange=null;return
 }
 const x=t.pos.x-f.pos.x,z=t.pos.z-f.pos.z
 if(x*m.front.x+z*m.front.z<.42*d){a.exchange=null;return}
 if(e&&(e.id!==t.id||now>e.end)){a.exchange=e=null}
 if(!e){
   // Remember pressure through committed motion. The decision clock
   // starts only when the fighter can actually take the step.
   if(a.phase==='strike'||a.phase==='windup'){
     if(m.contactLoad>.09||d<1.13){a.notice=t.id;a.noticedUntil=now+.34}
     return
   }
   const clash=(a.notice===t.id&&now<a.noticedUntil)||m.contactLoad>.09||m.touch>0&&m.near>.28
   const crowded=d<1.24&&(a.phase==='recover'||t.commit||m.near>.4)
   if(now<(a.readAgain||0)||(!clash&&!crowded))return
   const slip=(t.vel.x-f.vel.x)*m.side.x+(t.vel.z-f.vel.z)*m.side.z
   const side=Math.abs(slip)>.54?-Math.sign(slip):Math.abs(m.slide)>.08?Math.sign(m.slide):
     -(a.lastExit||a.strafe||1)
   const tired=f.stamina<34||m.traction<.5||m.strain>.46||f.hp<20
   const step=m.cadence||.35
   const time=tired?.39:Math.min(.29,step*(clash?.43:.61))
   a.exchange=e={id:t.id,side,state:tired?'yield':'angle',at:now+time,end:now+time+(tired?.04:.36)}
   a.notice=null;a.lastExit=side;a.readAgain=e.end+.19
   a.exchanges=(a.exchanges||0)+1
   // Leave the active animation alone. Cancel stale spacing requests only.
   a.rushT=a.backT=a.exitUntil=a.resetUntil=0
   if(tired)a.replyUntil=0
 }
 if(a.phase==="strike"||a.phase==="windup")return
 if(e.state==='reply'){
   if(f.stagger>0||f.stamina<=28||a.block>0||d>desired+.38)a.exchange=null
   return
 }
 // A crowded or tired fighter needs a plant before changing intent.
 const stable=m.gait?.count>0&&m.traction>.5
 if(now<e.at||!stable||e.state==='yield'){
   a.cd=Math.max(a.cd,.04)
   return
 }
 // No guaranteed return. If the opponent disengages or maintains pressure,
 // finish the step. The regular guard and reaction delay remain in force.
 if(a.phase!=='guard'||f.stagger>0||a.block>0||d<.94||d>desired+.38||
   f.stamina<=32||m.traction<.51||m.strain>.42||m.recover>.09||a.boxed)return
 if(t.commit&&!t.stagger&&t.duel.recover<.045&&d<1.35)return
 e.state='reply';e.end=now+.25;a.strafe=e.side
 a.replyAt=now;a.replyUntil=e.end
}
