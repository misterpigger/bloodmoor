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
 const P=f.ragdoll.P;
 // Prefer the knee already drawn up, leaving the opposite hand to push.
 const fold=side=>P[side+'Leg']?.distanceTo(P.Spine2)??.8;
 const bias=fold('Right')-fold('Left');
 const tilt=(P.RightArm.y-P.LeftArm.y)/r.S;
 const arm=id=>f.limbs['arm'+id].dead||f.limbs['arm'+id].sev?2:f.limbF('arm'+id)+(f.sword&&id===f.mainArm?.28:0);
 const balance=arm('R')-arm('L')+tilt*.75;
 r.palm=balance>0?1:-1;
 r.asym=Math.min(1,Math.abs(balance)*1.6);
 r.kneel=Math.abs(bias)>.085?(bias>0?-1:1):r.rollT?(r.rollTh>0?-1:1):r.palm;
 r.method=caught>.56?'catch':r.rollT?'roll':Math.abs(tilt)>.13||r.asym>.65?'prop':'press';
 r.fold=Math.min(.85,Math.abs(bias)*1.7);
 r.caught=caught;
 r.p*=1-.19*caught;
 r.a*=1-.32*r.fold;
 r.b*=1-.14*caught;
 // A caught fall can skip the push-up. Still leave time to shift weight.
 const load=(f.armor.body?.def.cls==='plate'?.045:0)+Math.max(0,40-f.stamina)*.002;
 r.p=Math.max(.21-.1*caught,r.p);r.a=Math.max(.22-.05*caught,r.a);
 if(r.method==='catch'){
   // Keep the high brace. No return to a horizontal push-up.
   r.p=0;r.a=Math.max(.28,r.a);
 }
 r.b=Math.max(.405+load,r.b);r.c=Math.max(.415+load,r.c);
}
// Turn while the rear knee still carries the body, before setting the lead heel.
export function orientRise(r,h){
 if(!r.actor||r.st>=2)return;
 const d=r.actor.fwd(aim),v=r.f,angle=Math.atan2(d.x*v.z-d.z*v.x,d.dot(v));
 const max=h*2.35*smooth(r.t/.27)*(1-smooth((r.t-r.p)/r.a));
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
 const slope=rec.feet.every(Boolean)?smooth(Math.abs(rec.feet[0].y-rec.feet[1].y)/.24):0;
 const hurt=Math.max(f.limbF("legL"),f.limbF("legR"));
 rec.duration=.57+.12*slope+.16*hurt+.17*uneven+.13*smooth((45-f.stamina)/45);
 rec.settle=.076+.07*slope+.062*hurt+.095*uneven;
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
   if(f.footP!=null)footFlat(ankle,B[side+'ToeBase'],f.footP-.35+a.pitch+(a.grade||0),w,a.heading);
 }
 f.root.updateMatrixWorld(true);f.updateCaps();
}

// Drive the hands relative to the falling chest. Opposite impulses at
// the chest keep the reflex internal until the ground takes the load.
export function fallBrace(f,S,h,ground){
 const R=f.ragdoll,F=S.fall,ch=S.seg.che?.b;
 if(!ch||!f.alive||!R?.reflex||R.rise||R.pin||F.t>R.reflex)return;
 const c=ch.translation(),v=ch.linvel(),speed=Math.hypot(v.x,v.z);
 if(!F.line){
   F.front=f.fwd(new Vector3()).clone();
   F.line=F.front.clone();
 }
 if(speed>.4&&F.t<.36)F.line.lerp(aim.set(v.x/speed,0,v.z/speed),1-Math.exp(-h*22)).normalize();
 const n=F.line,forward=n.dot(F.front),side=n.x*F.front.z-n.z*F.front.x;
 const y=ground(c.x,c.z,c.y-.15),height=c.y-y;
 const effort=smooth((F.t-.04)/.14)*smooth((1.54-height)/.64)*smooth((height-.105)/.32);
 // A collapsing torso can be travelling down faster than sideways.
 const falling=smooth((-v.y-.32)/1.9);
 const urgency=Math.max(falling,smooth(speed/.48));
 if(!effort||!urgency)return;
 // Tuck on a backward fall. Let the downhill hand take load first.
 const reach=.17+.31*smooth((forward+.8)/1.5);
 for(const sign of [-1,1]){
   const id=sign===1?'L':'R',b=S.seg['ha'+id]?.b;
   if(!b||f.limbs['arm'+id].dead||f.limbs['arm'+id].sev)continue;
   const p=b.translation(),u=b.linvel();
   const x=c.x+n.x*reach+sign*.22*F.front.z,z=c.z+n.z*reach-sign*.22*F.front.x;
   const floor=ground(x,z,y+.06);
   if(Math.abs(floor-y)>.4||p.y<floor+.065)continue;
   const lead=sign*side;
   const low=Math.max(floor+.069,c.y-.385-.078*falling-.065*lead);
   const brace=smooth((p.y-floor-.055)/.14);
   const free=f.sword&&f.mainArm===id?.38:1;
   const w=effort*urgency*free*(.3+.7*brace)*(1-.67*Math.max(0,-lead));
   aim.set(x-p.x,low-p.y,z-p.z).multiplyScalar(196)
     .addScaledVector(knee.set(v.x-u.x,v.y-u.y,v.z-u.z),13)
     .clampLength(0,48).multiplyScalar(w*h*1.32);
   b.applyImpulse(aim,true);ch.applyImpulse(aim.negate(),true);
 }
}

// A landing has to precede a push-up, including on stairs and ramps.
export function readyToRise(r,h,ground){
 const hip=r.P.Hips,ch=r.P.Spine2;
 if(!hip||!ch)return true;
 let contacts=0;
 for(const n of ['Hips','Spine2','LeftLeg','RightLeg','LeftHand','RightHand','LeftFoot','RightFoot']){
   const p=r.P[n];if(!p)continue;
   if(p.y-ground(p.x,p.z,p.y-.04)<(n==='Hips'||n==='Spine2'?.23:.14))contacts++;
 }
 const speed=Math.hypot(hip.x-r.Q.Hips.x,hip.y-r.Q.Hips.y,hip.z-r.Q.Hips.z)/h;
 r.rest=(contacts>=2&&speed<1.6)?(r.rest||0)+h:0;
 // Rubble and other bodies can support the pelvis above the floor.
 // Require persistent rest there too, never a single slow tick at an apex.
 r.obstacleRest=!r.pin&&!r.dragged&&speed<.35?(r.obstacleRest||0)+h:0;
 return r.rest>.064||(contacts&&r.age>2.7&&speed<3)||r.obstacleRest>.31;
}
export function chooseStep(R,ground){
 const {base,f,gy,S}=R;
 let best=-Infinity;
 for(const sign of [-1,1]){
   const x=base.x+(.36*f.x+sign*.13*f.z)*S,z=base.z+(.36*f.z-sign*.13*f.x)*S;
   const y=ground(x,z,gy+.06),toe=ground(x+.14*f.x,z+.14*f.z,gy+.06);
   const heel=ground(x-.06*f.x,z-.06*f.z,gy+.06);
   const outer=ground(x+sign*.055*f.z,z-sign*.055*f.x,gy+.06);
   if(!Number.isFinite(y+toe+heel+outer))continue;
   const edge=Math.max(Math.abs(y-heel),Math.abs(y-outer),Math.abs(toe-y));
   const pain=R.actor.limbF(sign===1?'legL':'legR');
   const score=-edge*2.7-Math.abs(y-gy)-Math.abs(toe-y)*2-.22*pain+(sign===-R.kneel?.025:0);
   if(score>best){best=score;R.lead=sign;R.stepY=Math.max(-.18,Math.min(.18,y-gy))}
 }
 if(best>-Infinity)R.kneel=-R.lead;
}
