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
 const margin=D.subVectors(s.H,S).dot(front)-.068;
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
   if(cap(E,W,(side[0]===f.mainArm&&f.sword&&!f.throwHold&&!(f.throwT>=0)?.037:-.017)-D.subVectors(E,S).dot(front),-sg)){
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
   // Keep an unloaded supporting elbow from racing ahead of its mate.
   const support=n[0]!==f.mainArm&&f.offW>.88&&f.sword?.def.grip2<0&&!f.one&&!f.commit&&!f.thrust&&!f.throwHold&&!(f.throwT>=0);
   const freeSide=n[0]!==f.mainArm&&!f.spare&&!f.offG?.grab&&!f.grabMode;
   const loose=(!f.sword||freeSide&&!(f.offW>.1)&&!(f._hfW>.1))&&!f.offG?.grab&&!f.grabMode&&!f.spare&&!f.throwHold&&!(f.throwT>=0);
   const max=b.userData.severed?0:(f.duel?.countingIn?8:loose?12:support?11:22)*dt;
   if(prev.angleTo(q.normalize())>max){
     q.copy(qp.copy(prev).rotateTowards(q,max));changed=true;
   }
 }
 if(changed){
   updSub(f.bones.RightArm);updSub(f.bones.LeftArm);
   f.updateCaps();
   for(const j of f._jointPose||[])if(j?.prev)j.prev.copy(j.b.quaternion);
 }
 return changed;
}

// Preserve wrist orientation while opening the forearm pair. Both endpoints
// of each forearm must stay in separate half-spaces near a shared handle.
import {Quaternion} from 'three';
const rightW=vec(),leftW=vec(),rw=vec(),lw=vec(),axis=vec(),pole=vec(),et=vec(),qs=new Quaternion(),qp=new Quaternion();
function place(f,side,sg,wrist,amount,ik2,updSub){
 const B=f.bones,arm=B[side+'Arm'],elbow=B[side+'ForeArm'],hand=B[side+'Hand'];
 hand.getWorldQuaternion(qs);
 at(S,arm);at(E,elbow);
 const a=S.distanceTo(E),b=E.distanceTo(at(W,hand));
 if(a<.1||b<.1)return;
 // At full reach the projected elbow can switch sides in one solve.
 // Reserve a little flexion and blend towards a stable outward pole.
 const reach=axis.subVectors(wrist,S),d=reach.length();
 if(d<.015)return;
 reach.multiplyScalar(1/d);
 const limit=a+b,soft=.933*limit;
 if(d>soft)wrist.copy(S).addScaledVector(reach,soft+.052*limit*Math.tanh((d-soft)/(.052*limit)));
 const bend=et.subVectors(E,S);
 bend.addScaledVector(reach,-bend.dot(reach));
 const fallback=tmp.copy(left).multiplyScalar(sg*.105).addScaledVector(up,-.165).addScaledVector(front,-.042);
 fallback.addScaledVector(reach,-fallback.dot(reach));
 const w=Math.min(1,Math.max(0,(.117-bend.length())/.092));
 pole.copy(E).addScaledVector(fallback,w*w).addScaledVector(left,sg*amount*1.35).addScaledVector(up,-amount*.13);
 ik2(arm,elbow,wrist,pole,a,b,false);
 elbow.getWorldQuaternion(qp).invert();
 hand.quaternion.multiplyQuaternions(qp,qs).normalize();wristLimit(hand);updSub(hand);
}
export function clearGrip(f,ik2,updSub,final=false,measure=false){
 const s=f.sword,b=f.bones;
 if(!live(f)||!s||!f.mainArm||s.free||s.planted||f.throwHold||f.throwT>=0||
    f.offG?.grab||f.spare||f.limbs.armL.sev||f.limbs.armR.sev||!chest(b))return;
 at(rightW,b.RightHand);at(leftW,b.LeftHand);
 at(rw,b.RightForeArm);at(lw,b.LeftForeArm);
 const sep=axis.subVectors(leftW,rightW).dot(left);
 // If the forearms converge, test the closest points along both segments.
 if(sep>.119&&tmp.subVectors(lw,rw).dot(left)>.119)return;
 const u=tmp.subVectors(rw,rightW),v=D.subVectors(lw,leftW);
 const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v),ua=u.dot(axis),va=v.dot(axis);
 const t=Math.max(0,Math.min(1,(ua*vv-va*uv)/Math.max(1e-8,uu*vv-uv*uv)));
 const j=Math.max(0,Math.min(1,(t*uv-va)/Math.max(1e-6,vv)));
 const k=Math.max(0,Math.min(1,(j*uv+ua)/Math.max(1e-6,uu)));
 et.copy(axis).addScaledVector(v,j).addScaledVector(u,-k);
 const gap=et.length();if(measure)return gap<.091;
 if(gap>(final?.112:.115))return;
 // Use the existing separation normal until the wrists start to cross.
 axis.copy(et).normalize().addScaledVector(left,Math.max(.25,1-sep*9)).normalize();
 if(axis.dot(left)<.42)axis.copy(left);
 const need=Math.min(.135,(.121-gap)*1.26);
 const main=f.mainArm==='R'?.32:.68;
 rightW.addScaledVector(axis,-main*need);
 leftW.addScaledVector(axis,(1-main)*need);
 place(f,'Right',-1,rightW,need,ik2,updSub);
 place(f,'Left',1,leftW,need,ik2,updSub);
 f.updateCaps();
 return true;
}

// Reconcile both palm anchors after joint limits. Work in wrist space so
// the current hand orientation and the physical handle axis are preserved.
const goal=vec(),delta=vec(),other=vec();
export function fitHands(f,ik2,updSub){
 const s=f.sword,b=f.bones;
 if(!live(f)||!s||!f.mainArm||s.free||s.planted||s.stuck||
    s.def.kind==='fist'||f.revW>.05||!chest(b))return false;
 const hf=f._hfW||0,blend=hf*hf*(3-2*hf),joined=blend>.62
 const weight=joined?(blend-.62)/.38:Math.max(0,1-blend/.27)
 if(weight<=0)return false;
 let moved=false;
 for(let i=0;i<2;i++){
   if(i&&(f.throwHold||f.throwT>=0||f.spare||f.offG?.grab||!joined&&(f.one||!(f.offW>.93))||!(s.def.grip2<0)))break;
   const right=(f.mainArm==='R')!==!!i,side=right?'Right':'Left',sg=right?-1:1;
   const limb=f.limbs['arm'+side[0]];
   if(limb.dead||limb.sev)continue;
   const hand=b[side+'Hand'];
   hand.getWorldQuaternion(qs);
   goal.copy(s.H).addScaledVector(s.axis,i?(joined?Math.min(.5,s.len*.42):Math.min(-.166,s.def.grip2)):-.045)
     .sub(tmp.set(sg*.1,-.04,0).applyQuaternion(qs));
   at(W,hand);delta.subVectors(goal,W);
   if(delta.lengthSq()<.000324)continue;
   goal.copy(W).add(delta.clampLength(0,joined?.075:.15).multiplyScalar(weight));
   at(other,b[right?'LeftHand':'RightHand']);
   const sep=delta.subVectors(goal,other).length();
   if(sep<.118)goal.addScaledVector(delta.normalize(),.118-sep);
   place(f,side,sg,goal,0,ik2,updSub);moved=true;
 }
 if(moved)f.updateCaps();
 return moved;
}

// Share residual error after angular limits. Preserve the previous sweep and
// remove only the velocity that would stretch the constraint further.
export function tether(f){
 const s=f.sword;
 if(!live(f)||!s||!f.mainArm||s.free||s.planted||s.stuck||f.throwHold||f.throwT>=0||
    s.def.kind==='fist'||f.revW>.05||f._hfW>.05||f.rec||f.one||f.spare||f.offG?.grab||!(f.offW>.93&&s.def.grip2<0))return;
 offset.set(0,0,0);
 for(let i=0;i<2;i++){
  const right=(f.mainArm==='R')!==!!i,hand=f.bones[right?'RightHand':'LeftHand'];
  hand.getWorldQuaternion(qs);
  at(W,hand).add(tmp.set(right?-.1:.1,-.04,0).applyQuaternion(qs));
  delta.copy(W).sub(s.H).sub(offset).addScaledVector(s.axis,i?-Math.min(-.166,s.def.grip2):.045);
  const err=delta.length(),limit=i?.145:.083;
  if(err>limit)offset.addScaledVector(delta,1-limit/err);
 }
 // The support wrist can pull the handle out of the primary palm
 // exactly when the arms change sides. Give the primary anchor the
 // final say on contradictory constraints. Keep all endpoint velocities.
 const main=f.bones[f.mainArm==='R'?'RightHand':'LeftHand'];
 main.getWorldQuaternion(qs);
 at(W,main).add(tmp.set(f.mainArm==='R'?-.1:.1,-.04,0).applyQuaternion(qs));
 delta.copy(W).sub(s.H).sub(offset).addScaledVector(s.axis,.045);
 const residual=delta.length();
 if(residual>.06)offset.addScaledVector(delta,1-.06/residual);
 if(offset.lengthSq()<1e-8)return;
 // A sharp reversal can exhaust the wrist speed budget. Share the
 // excess travel with the held body without creating launch velocity.
 offset.clampLength(0,Math.min(.115,Math.max(.044,W.distanceTo(s.H)-.102,.044+Math.max(0,offset.length()-.08))));
 const normal=delta.copy(offset).normalize();
 const speed=Math.max(0,tmp.subVectors(f.vel,s.Hv).dot(normal))*.64;
 for(const pt of [s.H,s.Hp,s.T,s.Tp])pt.add(offset);
 s.Hv.addScaledVector(normal,speed);s.tipVel.addScaledVector(normal,speed);
 if(s.rb){
   s.v.addScaledVector(normal,speed);s.rb.setTranslation(s.H,true);s.rb.setLinvel(s.v,true);s.setCom(s.com);
 }else if(s.hsw?.b&&!s.hsw.att){
   const b=s.hsw.b;
   b.setTranslation(tmp.copy(b.translation()).add(offset),true);
   b.setLinvel(tmp.copy(b.linvel()).addScaledVector(normal,speed),true);
 }
}

// A per-joint speed clamp can undo part of the paired IK correction.
// Backtrack along the already limited motion until both forearms clear.
export function safePair(f,names,updSub){
 if(!f.poseHistory||!(f.offW>.88)||f.one||!(f.sword?.def.grip2<0))return;
 let changed=false;
 for(let pass=0;pass<4&&clearGrip(f,null,null,true,true);pass++){
   for(const name of names)f.bones[name].quaternion.slerp(f.poseHistory[name],pass===3?1:.5);
   updSub(f.bones.RightArm);updSub(f.bones.LeftArm);
   changed=true;
 }
 if(changed){
  f.updateCaps();
  for(const j of f._jointPose||[])if(j?.prev)j.prev.copy(j.b.quaternion);
 }
}

// Hand fitting preserves the previous world orientation as the elbow moves.
// Enforce the local wrist cone after that conversion too. Only the hand
// rotates here, so neither the elbow nor the paired wrist positions move.
const rest=new Quaternion()
function wristLimit(hand){
 if(!hand.userData.bq||hand.userData.severed)return false;
 const q=hand.quaternion,base=rest.fromArray(hand.userData.bq).normalize()
 const angle=base.angleTo(q.normalize())
 if(angle<=1.19)return false
 q.slerp(base,1-1.19/angle).normalize()
 return true
}
// Move axial rotation up the chain around the elbow-to-wrist line.
// The inverse rotation on the wrist keeps the hand in world space.
// This leaves wrist flexion free to follow the handle, with a damped
// response that is independent of the number of IK passes.
const twist=new Quaternion(),relative=new Quaternion(),turn=vec()
function rollGrip(f,hand,name,dt){
 const b=hand.parent,q=hand.quaternion,prev=f.poseHistory?.[name]
 if(!prev||!hand.userData.bq||hand.userData.severed||!b||!dt)return
 const dir=turn.copy(hand.position).normalize()
 relative.multiplyQuaternions(q,rest.fromArray(hand.userData.bq).invert()).normalize()
 const axial=relative.x*dir.x+relative.y*dir.y+relative.z*dir.z
 const r=2*Math.atan2(axial*Math.sign(relative.w),Math.abs(relative.w))
 const start=f.poseHistory[name.replace('Hand','ForeArm')]
 const room=start?Math.max(0,16*dt-start.angleTo(b.quaternion)):0
 const budget=Math.min(6*dt,room)
 const share=Math.min(budget,Math.max(-budget,.58*r))
 twist.setFromAxisAngle(dir,share)
 b.quaternion.multiply(twist).normalize()
 q.premultiply(twist.invert()).normalize()
 const target=rest.fromArray(hand.userData.bq)
 const angle=q.angleTo(target)
 if(angle>.49){
   const bend=.49+.36*Math.tanh((angle-.49)/.36)
   q.slerp(target,1-bend/angle)
 }
 const dist=prev.angleTo(q)
 const gain=Math.min(1-Math.exp(-dt*39),10*dt/Math.max(1e-5,dist))
 q.slerp(prev,1-gain).normalize()
}
export function finishWrists(f,updSub,dt){
 if(!live(f)||!f.mainArm)return
 for(const name of ['RightHand','LeftHand']){
   const hand=f.bones[name]
   const held=f.sword&&!f.sword.free&&!f.sword.stuck&&f.sword.def.kind!=='fist'&&
     !f.throwHold&&!(f.throwT>=0)&&!f.rec&&
     (name[0]===f.mainArm||f.offW>.93&&!f.spare&&!f.one&&!f.offG?.grab)
   const changing=!held&&!f.one&&!f.spare&&!f.offG?.grab&&f.sword?.def.kind==='blade'&&
     !f.throwHold&&!(f.throwT>=0)&&!f.rec&&(f._hfW>0||f.manualGrip||f.duel?.releasePalm>0)
   const easing=!held&&!changing&&!f.spare&&!f.offG?.grab&&f.sword?.def.kind==='blade'&&
     !f.throwHold&&!(f.throwT>=0)&&!f.rec&&f.duel?.poseItem===f.sword
   if(held||changing||easing)rollGrip(f,hand,name,dt)
   // A momentary loss of grip (for example during blade contact)
   // must obey the same wrist speed budget as the two adjacent poses.
   const prev=f.poseHistory?.[name]
   const limit=dt*(f.throwHold||f.throwT>=0?17:12)
   const clampStep=prev&&dt>0&&!hand.userData.severed&&prev.angleTo(hand.quaternion)>limit
   if(clampStep)hand.quaternion.copy(qp.copy(prev).rotateTowards(hand.quaternion,limit))
   if(wristLimit(hand)||held||changing||easing||clampStep){
     updSub(hand.parent)
     const j=f._jointPose?.[name==='RightHand'?2:5]
     if(j?.prev)j.prev.copy(hand.quaternion)
   }
 }
}
