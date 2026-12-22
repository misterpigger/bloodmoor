const sat=x=>Math.min(1,Math.max(0,x));
export function pressure(f,list,h){
 const m=f.duel;
 let near=0,frame=0,crowd=0,angle=0,bx=0,bz=0;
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
   bx=x/Math.max(.01,d);bz=z/Math.max(.01,d);
   const offset=(m.side.x*x+m.side.z*z)/Math.max(.01,d);
   const sg=f.mainArm==='L'?-1:1;
   angle=(sg*.29-offset*.42)*near;
  }
 }
 const free=f.sword&&f.sword.def.kind!=='fist'&&!f.wrestler&&!f.grabMode&&!f.offG?.grab&&!f.throwHold&&!(f.throwT>=0);
 m.angle=(m.angle||0)+((free?angle*(1-Math.abs(m.crowdPush))*(f.commit?.39:1):0)-(m.angle||0))*(1-Math.exp(-13*h));
 m.near=(m.near||0)+(near-(m.near||0))*(1-Math.exp(-h*(near>m.near?23:10)));
 m.frame=(m.frame||0)+(sat(frame+(crowd>1?.23:0))-(m.frame||0))*(1-Math.exp(-h*5));
 // Only the motor applies this constraint. Rotate its direction smoothly
 // when the nearest body changes, never erase yesterday's acceleration.
 const blend=1-Math.exp(-h*(near>0?32:22));
 m.blockX=(m.blockX||0)+(bx-(m.blockX||0))*blend;
 m.blockZ=(m.blockZ||0)+(bz-(m.blockZ||0))*blend;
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
   const t=m.check.endPoint||m.check.target.chest,k=m.crowdPush;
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
export function makeRoom(f,t,wish,list,now,pit,unsafe,freeAt,groundY){
 const m=f.duel,a=f.ai;
 if(!m||f.wrestler||f.grabMode||f.offG?.grab||f.dummy)return;
 // In a prolonged body lock, let the unweighted foot leave first.
 // Retain a selected side through short interruptions in contact.
 const e=a.exchange?.id===t?.id&&now<a.exchange?.end?a.exchange:null;
 const engaged=m.touch>0&&m.near>.34&&!m.check&&m.grounded;
 a.lockTime=engaged?now-(a.lockStart??=now):0;
 if(!engaged)a.lockStart=null;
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
  // Test exits against the actual collision map. Prefer the side
  // with space for both steps, including along a wall and at a drop.
  const space=(side,back)=>{
    for(const scale of [.52,1]){
      const x=f.pos.x+scale*(side*m.side.x-back*m.front.x);
      const z=f.pos.z+scale*(side*m.side.z-back*m.front.z);
      if(pit&&unsafe(x,z))return false;
      const y=groundY(x,z,f.pos.y+.25);
      if(Math.abs(y-f.pos.y)>.32||!freeAt(x,y+.045,z,.265))return false
    }
    return true
  };
  const clearL=space(-.69,.13),clearR=space(.69,.13);
  a.wallSide=Number(clearR)-Number(clearL);
  a.wallBack=!space(0,.70);
  a.boxed=!clearL&&!clearR;
  if(!clearL)left+=1.3;if(!clearR)right+=1.3;
  const tired=f.stamina<32||f.hp<35;
  const alarm=m.strain>.25||m.contactLoad>.22||f.stagger>.055;
  const wary=a.temper==='wary',bold=a.temper==='hot';
  const pressed=m.near>.07||m.frame>.39;
  if(!e&&pressed&&(alarm||tired)&&now>=(a.hesitateAgain||0)&&!m.check){
    const pause=(wary?.54:bold?.235:.39)+(tired?.25:0);
    a.resetUntil=now+pause;
    a.hesitateAgain=now+pause+(bold?1.9:1.04);
    a.breakSide=a.wallSide||Math.sign(left-right)||a.arcSide||a.strafe||1;
    if(a.phase==='guard')a.cd=Math.max(a.cd,pause*.67)
  }
  if(!e&&a.lockTime>.19&&now>=(a.unstickAgain||0)&&!a.boxed&&a.phase!=='strike'){
    const slip=t?.vel?t.vel.dot(m.side):0;
    a.breakSide=a.wallSide||Math.sign(left-right)||(Math.abs(slip)>.32?-Math.sign(slip):a.strafe||1);
    a.resetUntil=now+.34;a.unstickAgain=now+.85;
    a.contestUntil=0;a.exitUntil=0;
  }
  a.blockedLane=block;
  a.clearance=Math.max(-.78,Math.min(.78,left-right));
  if(!e&&m.near>(armed?.28:.45)&&now>=(a.exitAgain||0)&&a.phase!=='strike'&&
     (armed&&now>=(a.insideUntil||0)||m.near>.76||f.stamina<35||m.recover>.04||m.press>.21||a.phase==='recover')){
    a.peel=Math.sign(a.clearance)||a.arcSide||a.strafe||1;
    a.exitUntil=now+(armed?.48:.42);a.exitAgain=now+(armed?.85:1.08);
  }
 }
 // One movement decision per tick. No counter-steering during a grip,
 // or while another controller owns a committed step.
 if(m.heldUntil>0)return;
 const committed=a.phase==='strike'||a.phase==='windup';
 if(m.check){
  // Step through the extension only. Release the forward drive on
  // contact so the trailing foot can collect under the hips.
  const c=m.check;
  wish.multiplyScalar(.13).addScaledVector(m.front,c.done?-.18:now-c.start<.07?.31:.63);
 }else if(committed){
  // Leave the committed step alone; the pit edge test below still applies.
 }else if(e&&e.state!=='reply'){
   const retreat=e.state==='yield'
   const side=a.boxed?0:a.wallSide||e.side
   // Angle off moving pressure. Keep a little forward intent when the
   // gap has already reopened, so the step follows an arc.
   const room=sat((1.44-f.pos.distanceTo(t.pos))/.56)
   const back=a.wallBack?0:retreat?-.72:-.06-.86*room
   wish.multiplyScalar(.16).addScaledVector(m.front,back)
    .addScaledVector(m.side,side*(retreat?.43:.53+.35*room))
 }else if(now<a.resetUntil){
  wish.multiplyScalar(.26).addScaledVector(m.front,a.wallBack?0:-.58)
    .addScaledVector(m.side,a.boxed?0:.62*(a.wallSide||a.breakSide))
 }else{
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
 // Avoid driving straight into a body during recovery or windup.
 // Turn unused travel into an arc only if an exit is clear.
 if(!m.check&&!committed&&armed&&m.near>.08&&!e){
   const push=Math.max(0,wish.dot(m.front))*sat(1.7*m.near)
   wish.addScaledVector(m.front,-push)
   if(!a.boxed)wish.addScaledVector(m.side,push*.76*(a.wallSide||a.lastExit||a.strafe||1))
 }
 // Stay with the decision for a fraction of a stride. A blocked
 // retreat becomes a sidestep. Leave committed motion alone.
 if(!m.check&&a.phase!=='strike'&&a.phase!=='windup'){
   if(a.wallBack&&wish.dot(m.front)<0){
     const loss=-wish.dot(m.front);
     wish.addScaledVector(m.front,loss);
     if(!a.boxed)wish.addScaledVector(m.side,loss*(a.wallSide||a.peel||a.strafe||1))
   }
   if(a.boxed)wish.addScaledVector(m.side,-wish.dot(m.side));
   else if(a.wallSide&&a.wallSide*wish.dot(m.side)<0)
     wish.addScaledVector(m.side,-1.62*wish.dot(m.side));
   wish.clampLength(0,1)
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
