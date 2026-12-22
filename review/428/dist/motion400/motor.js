const trialParams=new URLSearchParams(location.search);
const trial=(key,a,b,c)=>trialParams.get('v_'+key)==='A'?a:(trialParams.get('v_'+key)||(key==='kick'?'C':'B'))==='C'?c:b;
import {carry,support as braceLoad} from '../motion389/support.js';
import {bearing} from '../motion387/load.js';
import * as THREE from 'three';
import {footController} from './footwork.js';
export function createMotor(api){
const {V,clamp,sstep,lerp,WMASS,FSCALE,Y_AXIS,freeLook}=api;
const advanceFeet=footController(api),slots=['head','body','arms','legs'];
const jointDelta=V(),jointAxis=V(),_qr=new THREE.Quaternion();
const duelWeights={nasal:1.6,sallet:3.3,kettle:2,bascinet:3.1,greathelm:4,mail:9,brigandine:7,plate:11,gothic:10,vambraces:3,gvambraces:4,greaves:4,ggreaves:6};
function motorNode(y,m){
  return {x:V(0,y,0),v:V(),old:V(),goal:V(0,y,0),inv:1/m};
}
function footNode(sign){return {sign,p:V(),start:V(),goal:V(),home:V(),phase:1,lift:0};}
class DuelMotor{
  constructor(f){
    this.f=f;
    this.hip=motorNode(0,34);this.ribs=motorNode(.44,26);this.head=motorNode(.71,6);
    this.nodes=[this.hip,this.ribs,this.head];
    this.feet=[footNode(-1),footNode(1)];this.freeLook=f.freeLook??freeLook();
    this.front=V();this.side=V();this.support=V();this.prevV=f.vel.clone();this.dv=V();
    this.weapon=null;
    this.angle=0;this.flex=V();this.flexV=V();this.rebound=V();this.yield=V();
    this.shiftLoad=V();this.lean=V();this.leanV=V();
    this.sideImpulse=0;this.sideRoll=0;this.turnLag=0;this.turnV=0;this.stop=0;this.stopV=0;this.buckle=0;this.impulse=this.freeSwing=0;
    this.kickback=this.slide=this.contactLoad=this.crowdPush=0;
    this.torsion=0;this.spin=0;this.strain=0;this.traction=1;this.landings=0;
    this.recover=0;this.bias=0;this.sink=0;this.load=0;this.press=0;
    this.coil=this.shift=this.strokeLoad=this.stepThrough=this.stepHold=this.arc=this.extend=this.elevation=0;this.frames=0;this.impacts=0;this.maxError=0;
    this.near=this.frame=this.favor=0;this.force=V();this.handStep=this.shoulderStep=0;
  }
  // Response to the requested ground velocity. Braking and turning share
  // the available ground force so diagonals do not get two budgets.
  drive(target,run,h){
    const f=this.f,v=f.vel;
    // Brake into contested space rather than running the sternum
    // through the opponent. Leave sideways and retreat inputs untouched.
    if(this.near>.06&&f.sword&&f.sword.def.kind!=='fist'&&!f.grabMode&&!f.wrestler&&!f.offG?.grab&&!this.check){
      // Brake only into the opponent. Preserve a clear tangent on passes.
      const ax=this.blockX||0,az=this.blockZ||0;
      const inward=Math.max(0,target.x*ax+target.z*az);
      // Keep a slow step available inside. A swing must not unlock a sprint.
      const approach=sstep(.04,.64,this.near);
      const factor=Math.max(0,inward-.28)*approach;
      target.x-=factor*ax;target.z-=factor*az;
    }
    const dx=target.x-v.x,dz=target.z-v.z;
    const err=Math.hypot(dx,dz),sp=Math.hypot(v.x,v.z);
    const brake=clamp(-(v.x*dx+v.z*dz)/Math.max(.01,sp*err),0,1);
    const lateral=Math.abs(this.side.x*dx+this.side.z*dz)/Math.max(.01,err);
    const support=.52+.48*this.traction;
    const mass=this.mass+this.held+(f.timber?.m||0)+(this.drag||0);
    // Reduce initial delay while budgeting traction for the whole carried load.
    const wet=f._wade?.61:1;
    const max=(run?14.1:15.5)*(1-.68*(1-(f.effort?.drive??1))*(1-brake))*support*wet*(1-.14*lateral)*(1+.18*brake)*81/mass;
    const k=Math.min(max/Math.max(.001,err),(run?7.4:10.4)+4.1*brake);
    const smooth=1-Math.exp(-h*(38+14*brake));
    this.force.x+=(dx*k-this.force.x)*smooth;this.force.z+=(dz*k-this.force.z)*smooth;
    // On a reversal, cancel the stale drive before it takes an extra step.
    const wrong=Math.min(0,this.force.x*dx+this.force.z*dz)/Math.max(1e-5,err*err);
    const cancel=1-Math.exp(-h*46);
    this.force.x-=wrong*dx*cancel;this.force.z-=wrong*dz*cancel;
    // Let the recovery step carry the collision. Keep lateral steering.
    if(this.giveTime>0){
      const x=this.giveX,z=this.giveZ;
      const oppose=Math.min(0,this.force.x*x+this.force.z*z)*.89*sstep(0,.1,this.giveTime);
      this.force.x-=x*oppose;this.force.z-=z*oppose;
    }
    const ax=this.force.x*h,az=this.force.z*h;
    v.x+=ax;v.z+=az;
    if(err<.01&&this.force.lengthSq()<.04){v.x=target.x;v.z=target.z;this.force.set(0,0,0)}
  }
  // Weighted constraints. A heavy pelvis moves less than the head when the neck is driven.
  link(a,b,length){
    jointDelta.subVectors(b.x,a.x);
    const l=jointDelta.length();if(l<1e-6)return;
    const k=(l-length)/(l*(a.inv+b.inv));
    a.x.addScaledVector(jointDelta,k*a.inv);
    b.x.addScaledVector(jointDelta,-k*b.inv);
  }
  recoil(point,dir,strength,lever){
    if(!(strength>0)||!this.f.chest)return;
    const across=Math.abs(dir.dot(this.side)),offset=Math.abs((point.x-this.f.chest.x)*this.side.x+(point.z-this.f.chest.z)*this.side.z);
    const turn=sstep(.25,1.15,strength*lever)*clamp(across*.72+offset*1.94,0,1);
    const j=strength*lerp(.8,trial("impact",.95,1.19,1.43),turn)*clamp(78/(this.mass||78),.68,1.1)*(this.grounded&&this.gait?.count===2?.84:1);
    jointAxis.copy(dir).normalize();
    jointDelta.subVectors(point,this.f.chest).clampLength(0,.64);
    // A loaded heel can roll with a shoulder blow. Transfer only the
    // horizontal component above the brace threshold into the catch step.
    const flat=Math.hypot(jointAxis.x,jointAxis.z);
    const load=j*flat*lever*lerp(4.65,trial('impact',4.8,5.6,6.6),turn);
    if(this.grounded&&load>2.65&&load>(this.hitLoad||0)){
      this.hitLoad=Math.min(8,load);this.hitTime=.215;
      (this.hitLine??=V()).copy(jointAxis).setY(0).normalize();
    }
    this.compressSpeed=Math.min(1.65,(this.compressSpeed||0)+Math.max(0,j*lever)*lerp(1.38,trial('impact',1.2,.86,.54),turn));
    const yaw=jointDelta.z*jointAxis.x-jointDelta.x*jointAxis.z;
    this.spin=clamp(this.spin+12*j*yaw*lever,-6,6);
    this.sideImpulse=clamp(this.sideImpulse+j*lever*(2.9*jointAxis.dot(this.side)-5*jointAxis.y*jointDelta.dot(this.side)),-4.1,4.1);
    this.recoilV=clamp((this.recoilV||0)+j*lever*(4*jointAxis.dot(this.front)-2.3*jointAxis.y),-4.4,4.4);
  }
  hit(name,n,speed){
    const node=/Head|Neck/.test(name)?this.head:/Leg|Foot|Hips/.test(name)?this.hip:this.ribs;
    const inertia=clamp(78/(this.mass||78),.68,1.12);
    const j=clamp(speed,0,9)*inertia;
    jointAxis.copy(n).normalize();
    node.v.addScaledVector(jointAxis,j*(node===this.head?.5:.34)).clampLength(0,3.8);
    // Resolve the moment of an off-centre contact around the ribs.
    // The leg takes less rotation than the shoulder. Keep vertical
    // motion in the linked masses so a glancing hit cannot launch a root.
    const side=/Left/.test(name)?-1:/Right/.test(name)?1:0;
    const arm=side*(node===this.hip?.116:.225);
    const moment=arm*jointAxis.dot(this.front);
    this.spin=clamp(this.spin+j*(.45*jointAxis.dot(this.side)+moment*2.35),-6,6);
    this.sideImpulse=clamp(this.sideImpulse+j*(.42*jointAxis.dot(this.side)-arm*jointAxis.y*1.72),-4.1,4.1);
    this.strain=Math.min(1,this.strain+j*.054);
    this.recover=Math.max(this.recover,.035*j);
    // Keep an impact vector until the next free sole can take load.
    // Ignore light recoil and vertical motion, including the head folding.
    const flat=Math.hypot(jointAxis.x,jointAxis.z);
    const load=j*flat;
    if(this.grounded&&load>2.65&&load>(this.hitLoad||0)){
      this.hitLoad=load;
      this.hitTime=.215;
      (this.hitLine??=V()).copy(jointAxis).setY(0).normalize();
    }
    this.impacts++;
  }
  carry(impulse,mass){
    this.drag=Math.max(this.drag||0,mass);
    this.ribs.v.addScaledVector(impulse,-1/36).clampLength(0,3.8);
    this.spin=clamp(this.spin-impulse.dot(this.side)*.038,-5,5);
  }
  // Resolve the change of support in world space. A fast look around
  // must not rotate the previous direction of load with the camera.
  transferWeight(h,sp,free){
    const f=this.f;
    const support=this.gait.count===2?1:this.gait.count?.86:.33;
    const k=free?this.traction*(.5+.5*support):0;
    const braking=clamp(-this.force.dot(f.vel)/Math.max(.9,sp)/15,0,1);
    const contact=clamp(this.bracing*.68+this.kickback*.46+this.contactLoad*.57+this.strain*.46,0,1);
    // Keep knee flexion through zero velocity. Release it once the body
    // has started moving away, even if the player holds the new direction.
    const stop=free?Math.max(braking*sstep(.32,1.66,sp),.69*contact):0;
    this.stopV+=h*((stop-this.stop)*438-this.stopV*31);
    this.stop=clamp(this.stop+h*this.stopV,0,1);
    const crease=free?Math.min(.048,.022*this.stop+.016*contact):0;
    this.buckle=lerp(this.buckle,crease,1-Math.exp(-h*24));
    // The leg takes the ground force. The trunk loads over that leg,
    // with an independent inertial response to an external shove.
    const t=jointDelta.copy(this.force).setY(0).clampLength(0,15);
    t.multiplyScalar(k*(.0073-.0038*braking)).addScaledVector(this.yield,free?.48:0);
    t.addScaledVector(this.front,free?-.065*contact:0);
    t.clampLength(0,.14);
    this.leanV.addScaledVector(t.sub(this.lean),h*390)
      .multiplyScalar(Math.exp(-h*27)).clampLength(0,1.8);
    this.lean.addScaledVector(this.leanV,h);
    // Move the pelvis toward the supporting ankle without chasing
    // the foot as it leaves the ground or dragging an airborne root.
    const weight=k*(.45*this.stop+.37*contact+.29*this.pivot);
    this.shiftLoad.lerp(jointDelta.copy(this.support).clampLength(0,.16)
      .multiplyScalar(weight),1-Math.exp(-h*14));
    // Preserve a small amount of angular momentum across fast turns.
    // The torso catches up as the support changes, the gaze leads it.
    const follow=free?clamp(-this.lookRate*.034,-.22,.22)*(1-.48*this.strokeLoad):0;
    this.turnV+=h*((follow-this.turnLag)*630-this.turnV*37);
    this.turnLag=clamp(this.turnLag+h*this.turnV,-.23,.23);
  }
  step(h){
    const f=this.f,v=f.vel,base=f.pos,s=f.sword;
    const sp=Math.hypot(v.x,v.z),fat=clamp(1-f.stamina/55,0,1);
    f.fwd(this.front);f.right(this.side);
    this.favor=lerp(this.favor,f.limbF("legL")-f.limbF("legR"),1-Math.exp(-7*h));
    this.compressSpeed=((this.compressSpeed||0)-h*125*(this.compression||0))*Math.exp(-h*14);
    this.compression=clamp((this.compression||0)+h*this.compressSpeed,0,.074);
    this.drag=(this.drag||0)*Math.exp(-h*15);
    this.giveTime=Math.max(0,(this.giveTime||0)-h);
    this.heldUntil=Math.max(0,(this.heldUntil||0)-h);
    this.load=0;
    for(const slot of slots)this.load+=duelWeights[f.armor[slot]?.def.id]||0;
    this.mass=([77,96,88,68][f.look?.b]||77)+this.load;
    this.held=s?(WMASS[s.def.id]||1.4):0;
    this.dv.subVectors(v,this.prevV).setY(0).clampLength(0,.8);
    this.prevV.copy(v);
    this.recover=Math.max(0,this.recover-h);this.strain*=Math.exp(-h*4);
    // Ease visual gaze recovery through an impact without damping the input.
    this.gazeLoad=lerp(this.gazeLoad||0,this.strain,1-Math.exp(-h*18));
    this.recoilV=((this.recoilV||0)-h*195*(this.recoilPitch||0))*Math.exp(-h*18);
    this.recoilPitch=clamp((this.recoilPitch||0)+h*this.recoilV,-.133,.118);
    this.sideImpulse=(this.sideImpulse-h*183*this.sideRoll)*Math.exp(-h*17);
    this.sideRoll=clamp(this.sideRoll+h*this.sideImpulse,-.143,.143);
    this.flexV.addScaledVector(this.flex,-286*h).multiplyScalar(Math.exp(-26*h));
    this.flex.addScaledVector(this.flexV,h).clampLength(0,.29);
    this.kickback*=Math.exp(-h*8);
    this.rebound.multiplyScalar(Math.exp(-h*8));
    this.slide*=Math.exp(-h*10);this.contactLoad*=Math.exp(-h*11);
    const give=jointDelta.copy(this.rebound).multiplyScalar(.155)
      .addScaledVector(this.front,-.097*this.kickback-.061*this.contactLoad)
      .addScaledVector(this.side,.099*this.slide).clampLength(0,.176);
    this.yield.lerp(give,1-Math.exp(-h*31));
    this.press*=Math.exp(-h*8);
    this.compress=(this.compress||0)*Math.exp(-h*5);
    this.bracing=lerp(this.bracing||0,Math.max(this.press,this.compress),1-Math.exp(-h*19));
    const reach=clamp((f.ctrl.z-.32)*2.5,0,1);
    // Use changes of hand target, not time spent holding a button.
    const c=f.ctrl,dx=(c.x-(this.cx??c.x))/h,dy=(c.y-(this.cy??c.y))/h,dz=(c.z-(this.cz??c.z))/h;
    this.cx=c.x;this.cy=c.y;this.cz=c.z;
    const support=this.grounded&&!f.rec&&!f.pin?this.traction*(this.gait?.count===2?1:.74):0;
    // Keep upper-body momentum through single support and brief flight.
    const groundedLoad=this.grounded&&!f.rec&&!f.pin?Math.max(.69,support):0;
    this.transfer=lerp(this.transfer??groundedLoad,groundedLoad,1-Math.exp(-h*12));
    const load=this.transfer*(1-.38*fat)*(1-.65*this.strain);
    const moving=f.commit||f.thrust;
    const stroke=moving?clamp(Math.hypot(dx,dy,Math.max(0,dz)*2)*.34,0,1):0;
    this.strokeLoad=lerp(this.strokeLoad,stroke*load,1-Math.exp(-h*(stroke>this.strokeLoad?24:8)));
    const wind=!moving&&!f.isPlayer&&f.ai?.phase==='windup';
    const twist=clamp(c.x*(moving?.31:.21)+clamp(dx*.026,-.13,.13)*this.strokeLoad,-.26,.26);
    this.coil=lerp(this.coil,twist*load+(this.follow||0)*.38,1-Math.exp(-12*h));
    this.shift=lerp(this.shift,.012*this.strokeLoad-(wind?.029*load:0),1-Math.exp(-18*h));
    // Follow through with the moving grip even when input has already
    // stopped. Filter lateral travel relative to the body so running
    // sideways and single-tick contact impulses do not wind the spine.
    const free=s&&!s.stuck&&!f.throwHold&&!(f.throwT>=0)&&!f.rec&&!f.pin;
    const sweep=free&&f.commit&&!f.thrust&&s.Hv?
      clamp((s.Hv.dot(this.side)-v.dot(this.side))*.043,-.19,.19):0;
    this.follow=lerp(this.follow||0,sweep,1-Math.exp(-h*(sweep?20:9)));
    // Separate the shoulder girdle from the slower turn of the ribs.
    // Recoil is filtered here without delaying control of the grip.
    const active=free&&!f.thrust&&s.def.kind!=='fist'&&!(f.throwF>0);
    const armTravel=active?clamp(.19*c.x+.46*this.follow,-.129,.129):0;
    this.arc=lerp(this.arc,armTravel,1-Math.exp(-h*17));
    this.extend=lerp(this.extend,active?.068*this.strokeLoad:0,1-Math.exp(-h*13));
    this.elevation=lerp(this.elevation,active?clamp((c.y-.12)*.24,-.078,.11):0,1-Math.exp(-h*16));
    // Hand input stays immediate. Keep its load on the torso for a
    // fraction of a stride as the hand releases or changes direction.
    const committed=f.commit&&!f.thrust;
    this.winding=lerp(this.winding||0,committed?1:0,1-Math.exp(-h*(committed?28:12)));
    const opening=.46+.47*this.winding;
    const sweepLoad=Math.abs(this.follow);
    // Use the current footprint as a lever. With the guard drawn to one
    // side the nearer leg loads. As the hand crosses, the other leg accepts
    // the weight. A stop on contact leaves the weight between the feet.
    const leadingSign=f.mainArm==='L'?1:-1;
    const planted=this.gait?.count||0;
    const anchored=active&&!f.grabMode&&!f.offG?.grab&&this.grounded&&planted&&
      f.kickT<0&&!f.rec&&!f.pin&&!(f.revW>.05)&&!f.crouch;
    // Blending support prevents the hips from freezing at heel strike
    // or when both feet are briefly clear on a running change of line.
    const plantedWeight=anchored?(1-.78*sstep(.65,3.2,sp))*(1-this.strain)*(1-.56*this.bracing)*load:0;
    this.purchase=lerp(this.purchase||0,plantedWeight,1-Math.exp(-h*(anchored?27:13)));
    const stance=active?this.purchase:0;
    const swingEffort=stance*(1-.26*(f.tissue?.core||0))*clamp(this.strokeLoad*1.72+sweepLoad*1.44,0,1);
    const moveAcross=clamp(c.x*1.85+this.follow*3,-1,1)*swingEffort;
    // Load the back leg in compression. Let a loaded shoulder travel
    // with the step and settle back over the feet after the check.
    this.pushLoad=lerp(this.pushLoad||0,this.crowdPush,1-Math.exp(-h*24));
    const draw=clamp(-leadingSign*c.x*2.7,0,1)*swingEffort;
    const travelInto=clamp(leadingSign*this.follow*7,0,1)*swingEffort;
    this.windSide=lerp(this.windSide||0,moveAcross,1-Math.exp(-h*14));
    this.into=lerp(this.into||0,travelInto*.55-.38*draw,1-Math.exp(-h*12));
    this.impulse=lerp(this.impulse||0,swingEffort,1-Math.exp(-h*(swingEffort?16:6)));
    // Push into the turn with the hip first. Let inertia unwind the
    // ribs beyond it instead of rotating the whole spine as one block.
    this.hipWind=lerp(this.hipWind||0,stance*clamp(dx*.062,-.17,.17)*this.strokeLoad+
      this.windSide*.145,1-Math.exp(-h*19));
    // A change of guard alone should never launch a stride. Carry
    // a short step only when the fighter is already closing ground.
    const closing=v.dot(this.front);
    if(active&&f.commit&&this.near<.12&&closing>.32&&sp<1.62&&support>.54&&sweepLoad>.057&&this.strokeLoad>.29)this.stepHold=.18;
    if(closing<-.05||this.near>.21)this.stepHold=0;
    this.stepHold=Math.max(0,this.stepHold-h);
    this.stepThrough=lerp(this.stepThrough,this.stepHold>0?.038:0,1-Math.exp(-h*(this.stepHold>0?19:5)));
    // Track extension while the arm is actually moving. Waiting until
    // it has used its full reach made the shoulder follow the punch late.
    const fistLoad=a=>a?.init&&!a.grab?clamp((a.vel.dot(this.front)-v.dot(this.front))*.27,0,1):0;
    const unarmed=!s&&!f.pin&&!f.rec&&!f.grabMode;
    const right=unarmed?fistLoad(f.fists?.R):0,left=unarmed?fistLoad(f.fists?.L):0;
    this.punch=lerp(this.punch||0,left-right,1-Math.exp(-h*17));
    this.reachLoad=lerp(this.reachLoad||0,Math.max(left,right),1-Math.exp(-h*(right||left?21:8)));
    const target=clamp(this.angle-leadingSign*.21*this.pushLoad+this.punch*.44+this.yield.dot(this.side)*1.84+f.ctrl.x*opening*(s?1:.4)+this.follow*.88+clamp(dx*.033,-.105,.105)*this.strokeLoad,-.51,.51);
    const muscle=clamp(1-.38*fat-.46*this.strain,.32,1);
    this.spin+=((target-this.torsion)*334*muscle-this.spin*30)*h;
    this.torsion=clamp(this.torsion+h*this.spin,-.62,.62);
    const yawChange=f.yaw-(this.viewYaw??f.yaw);
    this.lookRate=Math.atan2(Math.sin(yawChange),Math.cos(yawChange))/h;
    const {count,onFeet,sway,drop,stride,running}=advanceFeet(this,h,sp,fat,reach);
    // Use the feet as the clock. The rib cage follows pelvis rotation
    // with a delay, then the carried hands follow the ribs.
    const forward=v.dot(this.front),walk=sstep(.4,1.96,forward);
    const locomotion=onFeet&&!f.rec&&!f.pin&&!f.climb&&!(f.throwHold||f.throwT>=0||f.throwF>0);
    this.transferWeight(h,sp,locomotion&&f.kickT<0);
    braceLoad(this,h,locomotion&&f.kickT<0);
    bearing(this,h,locomotion&&f.kickT<0,sp);
    const travel=locomotion?stride*(1-.64*this.strain)*(1-.68*this.bracing):0;
    // The gait frame already follows the direction of travel. A lateral
    // plant still moves the shoulders even during a change of guard.
    const amplitude=travel*(.86+.14*walk)*(1-.44*this.pivot)*(1-.42*this.strokeLoad);
    // Pelvis initiates the stride. Ribs and shoulder blades follow with
    // different phase delays; suppress that motion during an active swing.
    const swing=Math.sin(clamp(this.twist/.152,-1,1)*1.34)*amplitude;
    this.swingLag=lerp(this.swingLag||0,swing,1-Math.exp(-h*11));
    this.shoulderStep=lerp(this.shoulderStep||0,swing,1-Math.exp(-h*21));
    this.handStep=lerp(this.handStep||0,this.swingLag,1-Math.exp(-h*18));
    // Carry a two-handed grip on the same step as the leading elbow.
    // The feet give us the phase even through flight and speed changes.
    // A change of grip cannot cancel a stride already underway.
    const runDrive=this.runBlend=lerp(this.runBlend||0,travel*running*walk*(1-.82*this.pivot),1-Math.exp(-h*15));
    const push=this.last;
    // Follow the measured interval between push-offs. In a sprint the
    // trailing leg often releases early, before the nominal clock expires.
    if(push!==this.pushFoot){
      if(this.pushAge>.22&&this.pushAge<.5)this.period=lerp(this.period||this.pushAge,this.pushAge,.47);
      this.pushFoot=push;this.pushAge=0
    }
    this.pushAge=(this.pushAge||0)+h;
    const period=clamp(this.period||.30,.26,.35);
    const phase=Math.min(1,this.pushAge/period);
    const apex=push?clamp(.5*(push.time/period-1),.065,.205):0;
    const rise=runDrive*(.026*Math.cos(2*Math.PI*(phase-apex+.055))-.0055);
    const extension=runDrive*sstep(1.7,3.8,v.dot(this.front))*(1-this.bracing);
    const release=extension*Math.cos(2*Math.PI*(phase-apex));
    this.runRise=lerp(this.runRise||0,rise+.006*release,1-Math.exp(-h*46));
    const stridePhase=clamp(this.twist/.115,-1,1);
    this.runArm=lerp(this.runArm||0,runDrive*stridePhase*(1-this.winding),1-Math.exp(-h*21));
    this.runRock=lerp(this.runRock||0,runDrive*sway*(1-this.winding),1-Math.exp(-h*17));
    // Free elbow leads the wrist. Flex on the forward pass and let
    // gravity lengthen the elbow as the arm passes the hip.
    const lead=clamp(this.twist/.128,-1,1)*(.46+.54*walk)*travel;
    this.freeSwing=lerp(this.freeSwing||0,lead,1-Math.exp(-h*17));
    const flexArm=.095*running+.12*Math.max(0,lead)+.037*lead*lead;
    this.elbowLift=lerp(this.elbowLift||0,flexArm*travel,1-Math.exp(-h*16));
    const acceleration=clamp(this.force.dot(this.front)*.0016,-.069,.074);
    // Keep weight on the braking leg as speed crosses zero.
    const brake=locomotion?sstep(4,17,-this.force.dot(v))*(1-this.pivot):0;
    this.brake=lerp(this.brake||0,brake,1-Math.exp(-h*(brake>this.brake?21:8)));
    const flex=(-.059+.026*running+.027*this.brake-.21*this.grade)*walk+acceleration+.016*(1-walk);
    // Transfer mass over a planted boot, then let the spine unfold on
    // release. Keep this independent of speed, including at a dead stop.
    const down=active&&moving?clamp((v.y-s.Hv.y)*.19,-.55,1):0;
    const effort=locomotion?(.045*(f.tissue?.core||0)+.032*this.strokeLoad+.038*down+.092*this.reachLoad+
      .086*this.bracing+.055*this.absorb+.026*this.near-.036*this.elevation/.11):0;
    const diff=effort-(this.flexion||0);
    this.flexRate=((this.flexRate||0)+diff*h*335)*Math.exp(-h*27);
    this.flexion=clamp((this.flexion||0)+h*this.flexRate,-.11,.24);
    const sweepSide=clamp(-.053*(f.tissue?.turn||0)+this.arc*.32+this.follow*.22+.042*this.punch,-.08,.08);
    this.sideLoad=lerp(this.sideLoad||0,locomotion?sweepSide:0,1-Math.exp(-h*12));
    this.pitchLoad=lerp(this.pitchLoad||0,flex*travel+.042*runDrive*(1-this.near)*(1-this.strokeLoad),1-Math.exp(-h*12));
    // Tilt inward on a curve and settle over the loaded leg on a cut.
    const curve=clamp(this.force.dot(this.side)*.0016,-.071,.071);
    this.curve=lerp(this.curve||0,curve*travel,1-Math.exp(-h*10));
    const relaxed=free&&onFeet&&!moving&&!f.block&&!f.grab&&!(f.throwF>0);
    const carriage=relaxed?stride*(.84+.16*running)*(1-sstep(.17,.435,Math.hypot(c.x-.12,c.y-.2)))*(1-.9*this.near)*(1-this.bracing):0;
    this.carryWeight=lerp(this.carryWeight||0,carriage,1-Math.exp(-h*(relaxed?10:15)));
    carry(this,h,relaxed?walk*stride*(1-this.pivot)*(1-this.near):0);
    const armFree=relaxed&&!f.grabMode&&!f.offG?.grab&&!f.spare&&!f.lamp&&!f.guardW()&&!f.check&&f.kickT<0;

    const aim=1-sstep(.17,.55,Math.hypot(c.x-.12,c.y-.2));
    this.looseArm=lerp(this.looseArm||0,armFree?aim*(1-this.near)*(1-this.strain)*(1-this.bracing):0,1-Math.exp(-h*(armFree?9:25)));
    // A soft guard follows the outside shoulder and unwinds on aim.
    const idleGrip=relaxed&&active&&!f.rev&&!f._hfOn&&s.def.kind!=='spear'&&
      !s.def.improv&&!f.guardW()&&!f.lamp&&!f.grabMode&&!f.offG?.grab;
    const easeGrip=idleGrip?(1-sstep(.04,.31,Math.hypot(c.x-.12,c.y-.2)))*(1-this.near)*
      (1-(f._shW||0))*(1-sstep(.02,.13,Math.abs(c.z-.42))):0;
    this.carriage=lerp(this.carriage||0,easeGrip,1-Math.exp(-h*(idleGrip?10:17)));
    // A planted side carries the pelvis while the other leg clears the ground.
    // Use the step already in progress, never a separate animation clock.
    this.bias=lerp(this.bias,sway,1-Math.exp(-18*h));
    const weight=clamp((this.mass+this.held+this.drag-76)/32,0,1);
    const landing=this.landings!==(this.seenLanding??0);
    this.seenLanding=this.landings;
    if(landing)this.settleV=(this.settleV||0)+stride*(.35+.47*running+.28*weight);
    this.settleV=((this.settleV||0)-440*(this.settle||0)*h)*Math.exp(-34*h);
    this.settle=clamp((this.settle||0)+this.settleV*h,0,.032);
    this.collar=lerp(this.collar||0,this.loadSide*stride*(1-.66*running)*(1-.7*this.strokeLoad),1-Math.exp(-16*h));
    this.roll=lerp(this.roll||0,this.bias*(.048+.009*running+.006*weight)*(.54+.46*stride),1-Math.exp(-22*h));
    this.breath=(this.breath||0)+h*(1.55+fat*1.35);
    this.rise=Math.sin(f.effort?.breath??this.breath)*(.009+.011*fat+.014*(f.effort?.vent||0))*(1-.7*stride);
    this.sink=lerp(this.sink,drop+.041*(f.effort?.yield||0)+.042*this.hurtLoad+.036*this.catchLoad+.065*this.absorb+.013*this.brake+this.settle+.048*this.bracing+.034*Math.max(0,-this.pushLoad)+.017*this.contactLoad+.016*this.near+.032*Math.min(1,this.drag/24)+.041*this.strain+.024*this.strokeLoad+.019*this.reachLoad,1-Math.exp(-21*h));
    const hip=this.hip,r=this.ribs,head=this.head;
    hip.goal.copy(this.gaitSide).multiplyScalar(this.bias*(.035-.016*running)).addScaledVector(f.bal,.19);
    hip.goal.addScaledVector(this.front,this.shift-.018*this.brake+.25*this.stepThrough+.009*this.strokeLoad+.029*this.reachLoad-.042*this.bracing).addScaledVector(this.side,.14*this.coil+.038*this.favor+.17*this.arc);
    // Move over the loaded boot, counterbalance with the chest.
    const plant=f.kickT>=0&&onFeet?sstep(0,.126,f.kickT)*(1-sstep(.29,.434,f.kickT)):0;
    // Don't lean outside the actual support when the feet are together.
    const width=Math.abs(jointDelta.subVectors(this.feet[0].p,this.feet[1].p).dot(this.side));
    const across=clamp(width*.24,.021,.081)*this.windSide;
    hip.goal.addScaledVector(this.side,across-.088*plant).addScaledVector(this.front,.071*this.into+.056*this.pushLoad+.093*plant);
    hip.goal.add(this.shiftLoad).add(this.centering);
    hip.goal.addScaledVector(this.front,.013*extension*Math.sin(2*Math.PI*(phase-apex+.14)));
    const stamp=f.kickForm==='A'?sstep(.134,.216,f.kickT)*(1-sstep(.287,.425,f.kickT)):0;
    const driveLow=stamp*(f.kickGoal?.sweep||0);
    const piston=f.kickT>=0?sstep(.088,.21,f.kickT)*(1-sstep(.244,.399,f.kickT)):0;
    hip.goal.addScaledVector(this.front,.065*stamp+.072*driveLow+.026*plant+
      (f.kickStyle==='run'?.094:f.kickForm==='B'?.055:.043)*piston);
    hip.goal.y=-this.sink-this.buckle-.031*plant-.134*stamp+.027*driveLow-.012*this.impulse;
    r.goal.copy(hip.goal).addScaledVector(this.front,.045+.042*reach+.007*this.strokeLoad+.01*weight*stride+.005*running*sstep(1,3,v.dot(this.front))+.0032*clamp(v.dot(this.front),-2,4)-.018*this.near)
      .addScaledVector(this.side,.056*this.torsion).addScaledVector(f.bal,.19);
    hip.goal.addScaledVector(this.stepLine,.046*this.catchLoad);
    r.goal.addScaledVector(this.stepLine,.053*this.catchLoad-.026*this.absorb);
    r.goal.addScaledVector(this.yield,.43).addScaledVector(this.front,.075*this.pushLoad);
    r.goal.addScaledVector(this.side,.028*plant+.027*this.windSide).addScaledVector(this.front,-.035*plant+.014*this.into);
    r.goal.addScaledVector(this.centering,-.52);
    hip.goal.addScaledVector(this.contactShift,.44);
    r.goal.add(this.contactShift);
    r.goal.y+=.44;
    head.goal.copy(r.goal).addScaledVector(this.front,.025);head.goal.y+=.27;
    for(const a of this.nodes){
      const w=a===hip?25:a===r?18*muscle+3:20;
      a.old.copy(a.x);
      a.v.addScaledVector(this.dv,a===hip?-.09:a===r?-.225:-.37);
      a.v.addScaledVector(jointDelta.subVectors(a.goal,a.x),w*w*h)
        .multiplyScalar(Math.exp(-1.51*w*h)).clampLength(0,4);
      a.x.addScaledVector(a.v,h);
    }
    for(let i=0;i<4;i++){
      this.link(hip,r,.44);this.link(r,head,.27);
      for(const a of this.nodes){
        const limit=a===hip?.085:a===r?.156:.21;
        jointDelta.subVectors(a.x,a.goal).clampLength(0,limit);a.x.copy(a.goal).add(jointDelta);
      }
    }
    for(const a of this.nodes)a.v.subVectors(a.x,a.old).multiplyScalar(1/h).clampLength(0,4);
    this.maxError=Math.max(this.maxError,Math.abs(hip.x.distanceTo(r.x)-.44),Math.abs(head.x.distanceTo(r.x)-.27));
    // Capture point beyond the stance calls for a recovery step. Preserve tangential motion.
    jointDelta.copy(r.x).setY(0).addScaledVector(v,.08).addScaledVector(r.v,.055).sub(this.support);
    const outside=Math.max(jointDelta.length()-(count===2?.265:.41),this.offCenter*.54*this.strain);
    if(count&&onFeet&&outside>0&&sp<2.8&&(sp<1.1||this.strain>.12||f.bal.lengthSq()>.0064)){
      jointDelta.normalize();
      f.balV.addScaledVector(jointDelta,Math.min(.4,outside)*h*8);
      if(outside>.12)this.recover=Math.max(this.recover,.14);
    }
    this.frames++;
  }
  balanceStride(B,dt){
    const f=this.f;
    // Measure the composed animation after the clip, turn and grip loads.
    // Reconcile only voluntary pitch, leaving impacts, floor work and
    // deliberate low poses alone. Correct in the parent's actual frame.
    const run=this.runBlend||0;
    const free=this.grounded&&!f.rec&&!f.pin&&!f.climb&&f.kickT<0&&!f.throwHold&&!(f.throwT>=0)&&!f.grabMode;
    const intent=free?Math.max(run,this.winding,this.near)*(
      1-sstep(.03,.34,Math.max(f.crouchAmt||0,f.duck||0,f._imp||0,f.bal.length(),this.catchLoad))):0;
    this.posture=lerp(this.posture||0,intent,1-Math.exp(-dt*20));
    if(this.posture<.005||!B.Neck)return;
    const hip=B.Hips.matrixWorld.elements,neck=B.Neck.matrixWorld.elements;
    const z=(neck[12]-hip[12])*this.front.x+(neck[14]-hip[14])*this.front.z;
    const tilt=Math.atan2(z,neck[13]-hip[13]);
    const neutral=.153+(-.025)*run+.009*this.winding-.019*this.near;
    const delta=tilt-neutral;
    const correction=(.048*Math.tanh(delta/.072)-delta)*this.posture;
    B.Spine.parent.getWorldQuaternion(_qr);
    jointAxis.copy(this.side).negate().applyQuaternion(_qr.invert()).normalize();
    B.Spine.quaternion.premultiply(_qr.setFromAxisAngle(jointAxis,clamp(correction,-.124,.068+.115*run)));
    return true;
  }
  stanceForce(lean,len){
    this.brace=0;
    if(!this.grounded||len<.035)return this.traction;
    // Project the support of each planted foot along the actual disturbance.
    const base=this.f.pos;let reach=-.18;
    for(const a of this.feet)if(a.phase===1&&a.supported)
      reach=Math.max(reach,((a.p.x-base.x)*lean.x+(a.p.z-base.z)*lean.z)/len);
    this.brace=reach+.073;
    const extra=clamp((this.brace-.16)*1.24,-.26,.21);
    return this.traction*(this.f.effort?.support??1)*(1+extra*sstep(.035,.145,len));
  }
  loadReaction(){
    const f=this.f,s=f.sword;
    if(s!==this.weapon){this.weapon=s;this.lastVel=null}
    if(s.stuck||f.throwHold){this.lastVel=null;return;}
    // The hand and torso share the reaction to acceleration of the load.
    if(this.lastVel){
      jointDelta.subVectors(s.Hv,this.lastVel).sub(this.dv).clampLength(0,1.1);
      this.ribs.v.addScaledVector(jointDelta,-this.held/33);
      this.spin-=jointDelta.dot(this.side)*this.held*.052;
    }else this.lastVel=V();
    this.lastVel.copy(s.Hv);
  }
  pose(B,flight=0){
    const f=this.f;
    jointDelta.copy(this.hip.x).applyAxisAngle(Y_AXIS,-f.yaw);
    // Smooth only the rendered root. World collision stays on the tread.
    jointDelta.y-=this.grounded?(this.compression||0):0;
    jointDelta.y+=Math.max(-.19,Math.min(.19,this.floorY-f.pos.y));
    const tuck=flight?(1-sstep(0,3.5,-f.vy))*flight:0;
    jointDelta.y-=.055*tuck;
    B.Hips.position.addScaledVector(jointDelta,100/FSCALE);
    // Share rotation down the spine. Avoid adding full guard rotation
    // to the end of an already deep pivot in the opposite direction.
    const lag=this.gaitYaw||0,step=this.twist||0;
    const unwind=-lag+clamp(lag,-.95,.95)*.25*sstep(.24,.89,Math.abs(lag));
    // As the stride opens, let the pelvis carry more of the turn.
    // Avoid layering full clip rotation and full gait rotation at a run.
    const run=this.gait?.running||0;
    const counter=(1.17-.25*run)*step+(.073-.009*run)*this.shoulderStep+(.043-.018*run)*this.swingLag;
    const cut=this.torsion*.86;
    const relative=unwind-counter+.33*this.coil-cut;
    const excess=relative-clamp(relative,-.95,.95);
    const wind=this.hipWind||0;
    const drive=sstep(.064,.22,Math.min(f.kickT,f.kickContact??.24))*(1-sstep(f.kickContact??.228,.383,f.kickT));
    B.Hips.rotateY(this.turn-this.coil-wind+(f.kickForm==='A'?.21:f.kickForm==='B'?.4:f.kickStyle==='run'?.46:.372)*drive);
    const counterKick=(f.kickForm==='A'?.13:f.kickForm==='B'?.27:.266)*drive;
    B.Spine.rotateY(-.6*counterKick);B.Spine1.rotateY(-.4*counterKick);
    B.Spine2.rotateZ(.044*drive);B.Neck.rotateZ(-.035*drive);
    B.Spine.rotateY(.48*unwind-.44*counter+.33*this.coil+.44*wind-.28*excess);
    B.Spine1.rotateY(.52*unwind-.31*counter-.39*excess+.58*this.turnLag);
    B.Spine2.rotateY(.42*this.turnLag);B.Neck.rotateY(-.74*this.turnLag);
    B.Spine2.rotateY(-.25*counter-.33*excess);
    // Resolve the rib line, active flexion and acceleration into one
    // tilt before sharing it between the two spine bones. The soft
    // limit acts on voluntary motion only. A stagger can exceed it.
    jointDelta.subVectors(this.ribs.x,this.hip.x).applyAxisAngle(Y_AXIS,-f.yaw).normalize();
    // Fold on takeoff, counter the extending leg, then bring the chest over the landing foot.
    const recoil=f.jumpKickAt!=null?flight*drive:0;
    const pitch=.041*flight+.058*tuck-.35*recoil;
    const fore=pitch+this.lean.dot(this.gaitFront)+(this.pitchLoad||0)+(this.flexion||0)+.024*(this.runRock||0)*(this.runArm||0);
    const side=.095*recoil+this.lean.dot(this.gaitSide)+(this.curve||0)+(this.sideLoad||0);
    const px=Math.asin(clamp(jointDelta.z,-.55,.55))+fore;
    const pz=-Math.asin(clamp(jointDelta.x,-.55,.55))+side;
    const norm=Math.hypot(px,pz);
    const free=.135+.105*flight+.032*this.catchLoad+.032*this.strain;
    const range=.12+.065*this.catchLoad+.055*this.strain;
    const angle=norm<=free?norm:free+range*Math.tanh((norm-free)/range);
    if(norm>.00001){
      jointAxis.set(px/norm,0,pz/norm);
      B.Spine.quaternion.premultiply(_qr.setFromAxisAngle(jointAxis,.57*angle));
      B.Spine1.quaternion.premultiply(_qr.setFromAxisAngle(jointAxis,.43*angle));
    }
    B.Neck.rotateX(.157*flight-.68*fore);B.Neck.rotateZ(-.62*side);
    B.Neck.rotateY(.33*wind+.102*this.shoulderStep+this.torsion*.34+.32*this.coil);
    B.Hips.rotateZ(this.roll+.025*this.collar);B.Spine.rotateZ(-.68*this.roll-.046*this.collar);
    B.Spine1.rotateZ(.64*this.sideRoll);B.Spine2.rotateZ(.36*this.sideRoll);
    B.Neck.rotateZ(.016*this.collar-.53*this.sideRoll);
    B.Spine1.rotateX(.64*(this.recoilPitch||0));B.Spine2.rotateX(.36*(this.recoilPitch||0));
    B.Spine2.rotateX(this.rise);B.Neck.rotateX(-this.rise*.84);
    jointDelta.subVectors(this.head.x,this.ribs.x).applyAxisAngle(Y_AXIS,-f.yaw).normalize();
    jointAxis.set(jointDelta.z,0,-jointDelta.x);
    const neckAngle=Math.asin(Math.min(.55,jointAxis.length()))*.68;
    if(neckAngle>.00001)B.Neck.quaternion.premultiply(_qr.setFromAxisAngle(jointAxis.normalize(),neckAngle));
    _qr.setFromAxisAngle(Y_AXIS,-this.torsion*.43);
    B.Spine1.quaternion.premultiply(_qr);B.Spine2.quaternion.premultiply(_qr);
  }
}
return DuelMotor;
}
