import {Vector3} from 'three';
const vec=()=>new Vector3();
const front=vec(),up=vec(),left=vec(),S=vec(),E=vec(),W=vec(),D=vec(),offset=vec(),tmp=vec();
const at=(v,b)=>v.setFromMatrixPosition(b.matrixWorld);
function chest(B){
 left.subVectors(at(S,B.LeftArm),at(E,B.RightArm)).normalize();
 up.subVectors(at(W,B.Neck),at(D,B.Spine1)).normalize();
 front.crossVectors(left,up).normalize();
 return front.lengthSq()>.9;
}
function live(f){
 return f?.duel&&f.alive&&!f.ragdoll&&!f.pin&&!f.climb&&!f.hang&&(!f.rec||f.rec.t>.54);
}
// Separate the normal component of a rebound from tangential movement.
// Translate the previous endpoints too so projection cannot create swing speed.
export function gripStop(f,s,rigid){
 if(!live(f)||!f.mainArm||s.free||s.planted||s.stuck||f.throwHold||f.throwT>=0||!chest(f.bones))return;
 at(S,f.bones[f.mainArm==='R'?'RightArm':'LeftArm']);
 const margin=D.subVectors(s.H,S).dot(front)-.025;
 if(margin>.13)return;
 const incoming=tmp.subVectors(f.vel,s.Hv).dot(front);
 const absorb=Math.max(0,incoming-Math.max(0,margin)*22);
 if(!absorb&&margin>=0)return;
 offset.copy(front).multiplyScalar(Math.max(0,-margin));
 for(const pt of [s.H,s.Hp,s.T,s.Tp])pt.add(offset);
 s.Hv.addScaledVector(front,absorb);s.tipVel.addScaledVector(front,absorb);
 if(rigid&&s.rb){
   s.v.addScaledVector(front,absorb);s.rb.setTranslation(s.H,true);s.rb.setLinvel(s.v,true);
   s.setCom(s.com);
 }else if(s.hsw?.b&&!s.hsw.att){
   const b=s.hsw.b;
   b.setTranslation(tmp.copy(b.translation()).add(offset),true);
   b.setLinvel(tmp.copy(b.linvel()).addScaledVector(front,absorb),true);
 }
 if(absorb>.15)f.duel.ribs.v.addScaledVector(front,-Math.min(.11,absorb*.035));
}
// Move a joint along a sphere of fixed bone length onto its allowed cap.
function cap(origin,end,minDepth,sg){
 D.subVectors(end,origin);
 const depth=D.dot(front);
 if(depth>=minDepth)return false;
 const l2=D.lengthSq();
 if(l2<.0001)return false;
 D.addScaledVector(front,-depth);
 if(D.lengthSq()<1e-6)D.copy(left).multiplyScalar(sg);
 const z=Math.min(minDepth,Math.sqrt(l2)*.94);
 end.copy(origin).addScaledVector(front,z).addScaledVector(D.normalize(),Math.sqrt(Math.max(0,l2-z*z)));
 return true;
}
export function armStops(f,pointBone,updSub){
 if(!live(f)||!chest(f.bones))return;
 const B=f.bones;
 let changed=false;
 for(const side of ['Right','Left']){
   const arm=B[side+'Arm'],elbow=B[side+'ForeArm'],hand=B[side+'Hand'];
   if(arm.userData.severed||elbow.userData.severed||hand.userData.severed||f.limbs['arm'+side[0]].sev)continue;
   const sg=side==='Left'?1:-1;
   at(S,arm);at(E,elbow);
   const raised=Math.max(0,Math.min(1,D.subVectors(E,S).dot(up)*4+.5));
   if(cap(S,E,-.129+.087*raised,sg)){
     pointBone(arm,E,true);updSub(arm);at(E,elbow);changed=true;
   }
   at(W,hand);
   if(cap(E,W,-.017-D.subVectors(E,S).dot(front),-sg)){
     pointBone(elbow,W,true);updSub(elbow);changed=true;
   }
 }
 if(changed){
   f.updateCaps();
   for(const j of f._jointPose||[])if(j?.prev)j.prev.copy(j.b.quaternion);
 }
}

// Capture the pose entering the simulation slice. Equipment transfers can
// rebuild the cached joints inside the slice and invalidate their histories.
export function beginPose(f,names){
 if(!f.duel||!f.alive||f.ragdoll||f.rec||f.climb||f.hang){f.poseHistory=null;return;}
 const history=f.poseHistory??={};
 for(const n of names){
   const q=f.bones[n].quaternion;
   (history[n]??=q.clone()).copy(q).normalize();
 }
}
export function finishPose(f,names,dt,updSub){
 if(!f.poseHistory||!f.alive||f.ragdoll||f.rec||f.climb||f.hang)return;
 let changed=false;
 for(const n of names){
   const b=f.bones[n],q=b.quaternion,prev=f.poseHistory[n];
   const max=b.userData.severed?0:24*dt;
   if(prev.angleTo(q.normalize())>max){
     q.copy(prev.rotateTowards(q,max));changed=true;
   }
 }
 if(changed){
   updSub(f.bones.RightArm);updSub(f.bones.LeftArm);
   f.updateCaps();
   for(const j of f._jointPose||[])if(j?.prev)j.prev.copy(j.b.quaternion);
 }
}
