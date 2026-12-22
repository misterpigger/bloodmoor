const sat=x=>Math.min(1,Math.max(0,x));
export function pressure(f,list,h){
 const m=f.duel;
 let near=0,frame=0,crowd=0,angle=0;
 for(const b of list){
  if(b===f||!b.alive||b.ragdoll||Math.abs(b.pos.y-f.pos.y)>1.1)continue;
  const x=b.pos.x-f.pos.x,z=b.pos.z-f.pos.z,r=x*x+z*z;
  if(r>7.84)continue;
  const d=Math.sqrt(r),front=(m.front.x*x+m.front.z*z)/Math.max(.01,d);
  if(d<1.95)crowd++;
  frame=Math.max(frame,sat((2.5-d)/1.65)*sat(front+.83));
  // Start yielding before contact on a fast approach. Side passes should
  // not compress the arms as if both fighters were facing one another.
  const closing=((f.vel.x-b.vel.x)*x+(f.vel.z-b.vel.z)*z)/Math.max(.01,d);
  const ahead=Math.min(.31,Math.max(0,closing*.105));
  const value=sat((1.36+ahead-d)/(.71+ahead))*sat((front-.15)*1.6);
  if(value>near){
   near=value;
   const offset=(m.side.x*x+m.side.z*z)/Math.max(.01,d);
   const sg=f.mainArm==='L'?-1:1;
   angle=(sg*.29-offset*.42)*near;
  }
 }
 const free=f.sword&&f.sword.def.kind!=='fist'&&!f.wrestler&&!f.grabMode&&!f.offG?.grab&&!f.throwHold&&!(f.throwT>=0);
 m.angle=(m.angle||0)+((free?angle*(1-Math.abs(m.crowdPush))*(f.commit?.39:1):0)-(m.angle||0))*(1-Math.exp(-13*h));
 m.near=(m.near||0)+(near-(m.near||0))*(1-Math.exp(-h*(near>m.near?23:10)));
 m.frame=(m.frame||0)+(sat(frame+(crowd>1?.23:0))-(m.frame||0))*(1-Math.exp(-h*5));
 // Back off the drive component without removing lateral motion.
 if(m.near>.1&&!f.wrestler&&!f.grabMode&&!f.offG?.grab){
  const k=Math.max(0,m.force.dot(m.front))*m.near*(.28+.38*m.near);
  m.force.addScaledVector(m.front,-k);
 }
}
export function fold(f,p){
 const m=f.duel;
 if(!m||f.throwHold||f.throwT>=0||f.sword?.stuck||f.sword?.def.kind==='fist')return;
 p.add(m.yield).addScaledVector(m.front,.108*m.crowdPush);
 if(!m.near)return;
 const x=p.x-f.chest.x,z=p.z-f.chest.z;
 const reach=x*m.front.x+z*m.front.z;
 const amount=Math.max(0,reach-.27-.095*m.crowdPush)*m.near*(f.thrust?.43:f.commit?.72:.91);
 const side=x*m.side.x+z*m.side.z;
 const sign=f.mainArm==='L'?-1:1;
 p.addScaledVector(m.front,-amount).addScaledVector(m.side,sign*Math.min(.124,amount*.79)*sat(1-Math.abs(side)/.29));
 if(m.check&&m.crowdPush>0){
   const t=m.check.target.chest,k=m.crowdPush;
   const dx=t.x-f.chest.x,dz=t.z-f.chest.z;
   if(dx*m.front.x+dz*m.front.z<.24)return;
   const scale=Math.min(1,.774/Math.max(.001,Math.hypot(dx,dz)));
   p.x+=(f.chest.x+dx*scale-.16*m.front.x-p.x)*k;
   p.y+=(f.chest.y+Math.max(-.16,Math.min(.13,t.y-f.chest.y-.04))-p.y)*k;
   p.z+=(f.chest.z+dz*scale-.16*m.front.z-p.z)*k;
 }
}

// Resolve crowding through footwork. Keep a chosen exit through the
// recovery so two flanking opponents do not mirror each other's turns.
export function makeRoom(f,t,wish,list,now,pit,unsafe){
 const m=f.duel,a=f.ai;
 if(!m||f.wrestler||f.grabMode||f.offG?.grab||f.dummy)return;
 const armed=!!f.sword&&f.sword.def.kind!=='fist'&&!t?.ragdoll&&!t?.offG?.grab;
 if(now>=(a.readSpace??0)){
  a.readSpace=now+.116;
  let left=0,right=0,block=0;
  for(const other of list){
   if(other===t||other===f||!other.alive||other.ragdoll||Math.abs(other.pos.y-f.pos.y)>.9)continue;
   const x=other.pos.x-f.pos.x,z=other.pos.z-f.pos.z;
   if(x*x+z*z>4)continue;
   // Predict the lane occupied by a third fighter a fraction of a step ahead.
   const px=x+.16*(other.vel.x-f.vel.x),pz=z+.16*(other.vel.z-f.vel.z);
   const along=px*m.front.x+pz*m.front.z,lateral=px*m.side.x+pz*m.side.z;
   const load=sat((2.29-px*px-pz*pz)*.55);
   if(along>0)block=Math.max(block,sat((1.42-along)*1.5)*sat((.85-Math.abs(lateral))*2.4));
   if(lateral>0)right+=load;else left+=load;
  }
  a.blockedLane=block;
  a.clearance=Math.max(-.78,Math.min(.78,left-right));
  if(m.near>(armed?.28:.45)&&now>=(a.exitAgain||0)&&a.phase!=='strike'&&
     (armed&&now>=(a.insideUntil||0)||m.near>.76||f.stamina<35||m.recover>.04||m.press>.21||a.phase==='recover')){
    a.peel=Math.sign(a.clearance)||a.arcSide||a.strafe||1;
    a.exitUntil=now+(armed?.48:.42);a.exitAgain=now+(armed?.85:1.08);
  }
 }
 // During sustained opposed contact choose a short drive or a lateral
 // release. Keep the decision stable across brief gaps between contacts.
 if(m.contactLoad>.145&&now>=(a.readBind||0)&&t?.duel){
   a.readBind=now+.65;
   a.contestUntil=now+.38;
   a.holdLine=f.stamina>35&&m.traction>.54&&m.strain<.43&&
      (a.temper==='hot'||m.contactLoad<=t.duel.contactLoad+.055);
   a.releaseSide=Math.sign(m.slide)||a.strafe||1;
 }
 if(m.check){
  // Step through the extension only. Release the forward drive on
  // contact so the trailing foot can collect under the hips.
  const c=m.check;
  wish.multiplyScalar(.13).addScaledVector(m.front,c.done?-.18:now-c.start<.07?.31:.63);
 }else if(now<a.contestUntil&&m.near<(armed?.62:.86)&&f.stagger<=0){
  wish.multiplyScalar(.26).addScaledVector(m.front,a.holdLine?.57:-.32)
    .addScaledVector(m.side,a.releaseSide*(a.holdLine?.18:.61)).clampLength(0,1);
 }else if(a.phase!=='strike'){
  const exit=now<a.exitUntil;
  if(exit)wish.multiplyScalar(.32).addScaledVector(m.front,armed?-.69:-.47);
  wish.addScaledVector(m.side,exit?.71*a.peel:(a.clearance||0)).clampLength(0,1);
 }
 // Redirect only voluntary forward travel, never a retreat or a committed action.
 if(a.blockedLane&&!m.check&&a.phase!=='strike'&&a.phase!=='windup'){
   const ahead=Math.max(0,wish.dot(m.front))*a.blockedLane;
   const side=Math.abs(a.clearance)>.12?Math.sign(a.clearance):a.peel||a.strafe||1;
   wish.addScaledVector(m.front,-.89*ahead).addScaledVector(m.side,.58*side*ahead).clampLength(0,1);
 }
 if(pit&&f.pos.y>-.1&&wish.lengthSq()>.01){
  const x=f.pos.x,z=f.pos.z;
  if(unsafe(x+wish.x*.51,z+wish.z*.51)){
    if(Math.abs(z)<pit.bw&&Math.abs(x)<pit.r+.4){
      wish.z=-z*1.25;
      if(unsafe(x+wish.x*.51,z+wish.z*.51))wish.x=0;
    }else{
      const k=Math.min(0,(wish.x*x+wish.z*z)/Math.max(.01,x*x+z*z));
      wish.x-=x*k;wish.z-=z*k;
    }
  }
 }
}
