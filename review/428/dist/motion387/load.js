import {Vector3,Quaternion} from 'three';
const axis=new Vector3(),line=new Vector3(),center=new Vector3(),push=new Vector3(),foot=new Vector3(),omega=new Vector3();
const inv=new Quaternion(),q=new Quaternion(),yawQ=new Quaternion();
const saturate=x=>Math.max(0,Math.min(1,x));
const limit=(x,l)=>Math.min(l,Math.max(-l,x));

// The projected mass is relative to the moving base. The support line
// joins actual contact patches, including toe roll, in that same frame.
export function bearing(m,h,active,speed){
 const f=m.f,[a,b]=m.feet;
 const L=active&&a.supported&&a.phase===1,R=active&&b.supported&&b.phase===1;
 const force=m.centering??=new Vector3(),target=m.weightTarget??=new Vector3();
 const torso=(26+m.load*.62+m.held)/ (66+m.load+m.held);
 center.copy(m.hip.x).multiplyScalar(.9-torso).addScaledVector(m.ribs.x,torso)
  .addScaledVector(m.head.x,.10).addScaledVector(m.ribs.v,.041).addScaledVector(f.bal,.26).setY(0);
 push.copy(center).addScaledVector(m.force,-.012).addScaledVector(f.balV,.052);
 target.set(0,0,0);
 let transfer=0;
 if(L||R){
   const start=L?a:b;
   foot.subVectors(start.p,f.pos).setY(0).addScaledVector(start.heading,.032+.105*saturate(start.pitch*2));
   if(L&&R){
    line.subVectors(b.p,f.pos).setY(0).addScaledVector(b.heading,.032+.105*saturate(b.pitch*2)).sub(foot);
    const t=saturate(axis.subVectors(push,foot).dot(line)/Math.max(.0001,line.lengthSq()));
    transfer=2*t-1;
    foot.addScaledVector(line,t);
   }else transfer=L?-1:1;
   // The next step, not a spring to the floor, carries forward travel.
   // Keep the lateral component of the reaction as the heel comes up.
   line.subVectors(foot,center);
   const roll=limit(line.dot(m.gaitSide),.149),fore=limit(line.dot(m.gaitFront),.138);
   target.copy(m.gaitSide).multiplyScalar(roll*(.245-.174*m.gait.running))
    .addScaledVector(m.gaitFront,fore*(.185-.137*m.gait.stride));
   const off=axis.subVectors(push,foot).length();
   m.offCenter=Math.max(0,off-(L&&R?.102:.168)-.083*speed);
   // A bent, loaded leg can arrest a compression. Do not feed motor
   // velocity back into the player or inject energy on release.
   if(m.strain>.03&&off>1e-4){
     axis.multiplyScalar(1/off);
     const outward=Math.max(0,f.balV.dot(axis));
     const give=saturate(1-4*m.offCenter);
     f.balV.addScaledVector(axis,-outward*(1-Math.exp(-h*7*give*m.traction)));
   }
 }else m.offCenter=0;
 m.loadSide=(m.loadSide||0)+(transfer-(m.loadSide||0))*(1-Math.exp(-h*14));
 force.lerp(target,1-Math.exp(-h*17));
}

// Inertial transitions on the local spine, before hand and foot constraints.
// Carry angular velocity through changes of source clip. Transport the hip
// orientation through world space when the facing direction changes.
const chain=['Hips','Spine','Spine1','Spine2','Neck','Head'];
export function transport(m,B,dt){
 const f=m.f;
 if(f.rec||f.pin||f.climb||f.ragdoll||!m.grounded||f.slideT>0||dt>.076||dt<=0){
  m.history=null;return;
 }
 if(!m.history){
  m.history=chain.map(n=>({rot:B[n].quaternion.clone(),vel:new Vector3()}));
  m.prevYaw=f.yaw;return;
 }
 const diff=f.yaw-m.prevYaw;m.prevYaw=f.yaw;
 const rotate=Math.atan2(Math.sin(diff),Math.cos(diff));
 if(Math.abs(rotate)>.69){m.history=null;return}
 yawQ.setFromAxisAngle(axis.set(0,1,0),-rotate);
 const alert=saturate(m.strokeLoad+m.strain+.65*m.reachLoad+.72*m.bracing+(f.throwHold||f.throwT>=0?1:0));
 for(let i=0;i<chain.length;i++){
  const joint=B[chain[i]],{rot,vel}=m.history[i];
  if(!i){rot.premultiply(yawQ);vel.applyQuaternion(yawQ)}
  q.copy(joint.quaternion).multiply(inv.copy(rot).invert()).normalize();
  const mag=Math.hypot(q.x,q.y,q.z);
  const ang=2*Math.atan2(mag,Math.abs(q.w));
  axis.set(q.x,q.y,q.z).multiplyScalar((q.w<0?-1:1)/Math.max(1e-9,mag));
  const freq=(i===0?36:i<4?39:45)+alert*22;
  const decay=Math.exp(-freq*dt);
  // Exact critically damped integration on the shortest rotation.
  omega.copy(vel).multiplyScalar(dt*decay).addScaledVector(axis,ang*(1-decay*(1+freq*dt)));
  vel.multiplyScalar((1-freq*dt)*decay).addScaledVector(axis,ang*freq*freq*dt*decay).clampLength(0,10);
  const step=omega.length();
  if(step>1e-7)rot.premultiply(q.setFromAxisAngle(omega.multiplyScalar(1/step),step)).normalize();
  // Keep the inertia local. The camera, intent and collision targets
  // are always sampled at the current simulation time.
  const allowed=(i===0?.128:.082)*(1-.55*alert);
  const error=rot.angleTo(joint.quaternion);
  if(error>allowed){
    rot.slerp(joint.quaternion,1-allowed/error);
    // Project velocity too. Position projection alone retains the
    // energy of the discarded arc and overshoots a stationary target.
    const extra=vel.dot(axis)-freq*allowed;
    if(extra>0)vel.addScaledVector(axis,-extra);
  }
  joint.quaternion.copy(rot);
 }
}
