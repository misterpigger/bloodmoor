import {Vector3} from 'three';
const aim=new Vector3(),knee=new Vector3();
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function setupRise(f,r,prone,kneel){
 const height=(f.ragdoll.P.Hips.y-r.gy)/(r.S||1);
 const caught=r.rollT?0:smooth((height-.25)/.29);
 if(caught>0){
   r.first=prone.map(([name,...coords],i)=>[name,...coords.map((v,j)=>v+(kneel[i][j+1]-v)*caught)]);
 }
 r.actor=f;
 // A caught fall can skip the push-up. Still leave time to shift weight.
 const load=(f.armor.body?.def.cls==='plate'?.045:0)+Math.max(0,40-f.stamina)*.002;
 r.p=Math.max(.21,r.p);r.a=Math.max(.22,r.a);
 r.b=Math.max(.405+load,r.b);r.c=Math.max(.415+load,r.c);
}
// Turn while the rear knee still carries the body, before setting the lead heel.
export function orientRise(r,h){
 if(!r.actor||r.st>=2)return;
 const d=r.actor.fwd(aim),v=r.f,angle=Math.atan2(d.x*v.z-d.z*v.x,d.dot(v));
 const max=h*2.35*smooth(r.t/.27);
 const a=Math.atan2(v.x,v.z)+Math.min(max,Math.max(-max,angle));
 v.set(Math.sin(a),0,Math.cos(a));
}
// Carry the actual stance over the ragdoll boundary. Replant one foot at
// a time with the same controller used during free movement.
export function transfer(f,P,R){
 if(!R?.actor)return;
 const rec=f.rec;
 rec.feet=[P.LeftFoot?.clone(),P.RightFoot?.clone()];
 const span=rec.feet.every(Boolean)?rec.feet[0].distanceTo(rec.feet[1]):.42;
 const uneven=smooth((span-.48)/.42);
 const hurt=Math.max(f.limbF("legL"),f.limbF("legR"));
 rec.duration=.65+.16*hurt+.17*uneven+.13*smooth((45-f.stamina)/45);
 rec.settle=.095+.062*hurt+.095*uneven;
 f.crouchK=.47+.12*uneven;
 f.ar=null;f._jointPose=null;
}
export function bridgeFeet(f,ik2,footFlat){
 const r=f.rec,m=f.duel;
 if(!r?.feet||!m||f.ragdoll||f.pin)return;
 const B=f.bones,w=smooth(r.t/(r.settle+.055));
 for(const a of m.feet){
   const side=a.sign===1?'Right':'Left',ankle=B[side+'Foot'];
   if(f.limbs['leg'+side[0]].sev)continue;
   ankle.getWorldPosition(aim).lerp(a.p,w);
   knee.copy(aim).addScaledVector(m.front,.8).addScaledVector(m.side,a.sign*.13);knee.y+=.36;
   ik2(B[side+'UpLeg'],B[side+'Leg'],aim,knee,f.legLen[0],f.legLen[1],false);
   if(f.footP!=null)footFlat(ankle,B[side+'ToeBase'],f.footP-.35+a.pitch,w,m.front);
 }
 f.root.updateMatrixWorld(true);f.updateCaps();
}
