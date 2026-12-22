import {receive} from '../motion389/support.js';
// One mass-weighted root contact per pair. The torso absorbs a share of
// the velocity change and can pull the support point outside the stance.
// Feed every contact into the same stance response. The relative velocity
// changes immediately. Shoulders yield before the foot takes the load.
export function respond(f,x,z,j,h,upper=0){
 const m=f.duel;
 f.vel.x+=x;f.vel.z+=z;
 // Once planted against pressure, absorb repeated pulses on that line.
 // A reversal or an unloaded foot still gets the full first response.
 const speed=Math.hypot(x,z);
 const brace=m.touch>0&&m.grounded&&m.gait?.count===2?
   sat(((m.pushX||0)*x+(m.pushZ||0)*z)/Math.max(.0001,speed))*sat(m.traction):0;
 receive(m,x,z,h);
 const gain=(.66+1.54*upper)*(1-.32*brace);
 m.ribs.v.x+=x*gain;m.ribs.v.z+=z*gain;
 const turn=x*m.side.x+z*m.side.z;
 m.spin=Math.max(-5,Math.min(5,m.spin+turn*(.78+3.1*upper)));
 const lean=(1-.48*brace)*(.57+.89*upper)/Math.max(.4,m.traction);
 f.balV.x+=x*lean;f.balV.z+=z*lean;
 // Give a displaced fighter a short chance to plant, without blocking
 // steering across the shove. Small sustained forces do not reset it.
 if(speed>.14&&m.grounded){
   const amount=sat((speed-.14)*1.25);
   if(amount>(m.giveTime||0)/.145){
     m.giveTime=.145*amount;m.giveX=x/speed;m.giveZ=z/speed;
   }
 }
 if(!upper){
   m.press=Math.max(m.press||0,Math.min(1,j/(h*650)));
   if(j>180*h)f.useStamina(m.press*4*h);
 }
 if(speed>.67)m.recover=Math.max(.16,m.recover);
}
function closeHold(f){
 return f.wrestler||f.duel?.heldUntil>0||f.offG?.grab?.B||f.fists?.R?.grab?.B||f.fists?.L?.grab?.B||f.sword?.def.kind==='fist';
}
function extent(f,x,z){
 const m=f.duel,along=m.front.x*x+m.front.z*z;
 const span=Math.sqrt(.348**2+(.273**2-.348**2)*along*along);
 const shield=f.spare&&!f.spare.s?Math.max(0,along)*.112:0;
 const chest=m.ribs.x.x*x+m.ribs.x.z*z;
 return span+shield+Math.max(-.028,Math.min(.112,chest));
}
// Share displacement with the ground through planted feet behind the load.
function inverse(f,x,z){
 const m=f.duel;
 let depth=0;
 if(m.grounded)for(const foot of m.feet)if(foot.phase===1&&foot.supported!==false)
  depth=Math.max(depth,(foot.p.x-f.pos.x)*x+(foot.p.z-f.pos.z)*z);
 const support=Math.min(1,depth/.23)*m.traction*Math.min(1,f.stamina/35);
 return 1/((m.mass+m.held)*(1+support*(m.gait?.count===2?.86:.41)));
}
// Only an extended, occupied arm in the line between the bodies
// can take load before torso contact. This is a brake, never a spring.
function frame(f,x,z){
 const m=f.duel,g=f.sword?.H;
 if(!g||f.sword.free||f.sword.stuck||m.check||f.pin||!m.grounded)return 0;
 const dx=g.x-f.pos.x,dz=g.z-f.pos.z;
 return sat((x*m.front.x+z*m.front.z-.36)*2)*sat((dx*x+dz*z-.18)*5)*
   sat((.51-Math.abs(dx*z-dz*x))*4)*sat((.67-Math.abs(g.y-f.chest.y))*4);
}
export function solveContact(a,b,h){
 const A=a.duel,B=b.duel,dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z;
 if(dx*dx+dz*dz>1.21||Math.abs(a.pos.y-b.pos.y)>1.4)return;
 const d=Math.hypot(dx,dz),nx=d>1e-5?dx/d:1,nz=d>1e-5?dz/d:0;
 const gap=(closeHold(a)||closeHold(b))?.565:Math.max(.597,extent(a,nx,nz)+extent(b,-nx,-nz));
 const depth=gap-d;
 if(depth<0){
   if(depth<-.224||closeHold(a)||closeHold(b)||Math.abs(a.pos.y-b.pos.y)>.39)return;
   const closing=(a.vel.x-b.vel.x)*nx+(a.vel.z-b.vel.z)*nz;
   if(closing<=0)return;
   const fa=frame(a,nx,nz),fb=frame(b,-nx,-nz);
   // A braced arm resists sooner, and yields as its supporting foot
   // lifts. Use the stronger contact only, not two stacked brakes.
   const leverage=(f,k)=>k*(.55+.45*f.duel.traction)*(.68+.32*sat(f.stamina/40))
     *(1-.38*f.duel.strain)*(f.commit?.75:1)
   const left=leverage(a,fa),right=leverage(b,fb);
   const softness=depth+.205*Math.max(left,right)+.019*Math.min(left,right);
   if(softness<=0)return;
   const ia=inverse(a,-nx,-nz),ib=inverse(b,nx,nz);
   const j=closing*(1-Math.exp(-h*48*sat(softness/.115)))/(ia+ib);
   respond(a,-nx*j*ia,-nz*j*ia,j,h);respond(b,nx*j*ib,nz*j*ib,j,h);
   A.contactLoad=sat(A.contactLoad+j*fa*.0038);
   B.contactLoad=sat(B.contactLoad+j*fb*.0038);
   return;
 }
 pairs.push(a,b);touched.add(a);touched.add(b);
 A.contacts=(A.contacts||0)+1;B.contacts=(B.contacts||0)+1;
 const ia=inverse(a,-nx,-nz),ib=inverse(b,nx,nz);
 const vx=a.vel.x-b.vel.x,vz=a.vel.z-b.vel.z;
 const normal=vx*nx+vz*nz,tangent=vz*nx-vx*nz;
 // Inelastic collision with compliant overlap. No spring energy on separation.
 const j=Math.max(0,Math.min(4.5,normal)/(ia+ib));
 const friction=Math.min((closeHold(a)||closeHold(b)?.17:.085)*j,Math.abs(tangent)/(ia+ib))*Math.sign(tangent);
 if(j>0){
   const x=j*nx-friction*nz,z=j*nz+friction*nx;
   respond(a,-x*ia,-z*ia,j,h);respond(b,x*ib,z*ib,j,h);
 }
 const correction=Math.max(Math.min(.05,.56-d),Math.min(.035,Math.max(0,depth-.003)*(1-Math.exp(-65*h))));
 const wa=ia/(.4+A.traction),wb=ib/(.4+B.traction);
 const first=correction*wa/(wa+wb);
 a.pos.x-=nx*first;a.pos.z-=nz*first;
 b.pos.x+=nx*(correction-first);b.pos.z+=nz*(correction-first);
}

// Sample attachments while stepping each actor. Resolve them after both
// have moved. Each hand contributes a bounded spring and a torque, with
// a shared linear impulse for both bodies. No order-dependent extra drive.
const pending=[]
let count=0
export function queueGrip(a,b,arm,G,delta,point,effort,brace,h){
 const A=a.duel,B=b.duel
 if(!A||!B)return 1
 const len=Math.hypot(delta.x,delta.z)
 const x=len>.001?delta.x/len:0,z=len>.001?delta.z/len:0
 const baseA=A.mass+A.held,baseB=B.mass+B.held
 const ia=inverse(a,-x,-z),ib=inverse(b,x,z)
 const hold=Math.sqrt((ia*baseA)/(ib*baseB))
 // Build load from zero on acquisition. The second hand shares
 // support, and a release cannot replay last tick's accumulated force.
 const blend=1-Math.exp(-h*24)
 G.age=(G.age||0)+h
 const slack=len>.026?Math.min(.56,len-.026)/len:0
 G.rx=(G.rx||0)+(delta.x*slack-(G.rx||0))*blend
 G.rz=(G.rz||0)+(delta.z*slack-(G.rz||0))*blend
 const c=pending[count]??={}
 count++
 c.a=a;c.b=b;c.arm=arm;c.G=G;c.x=point.x;c.z=point.z
 c.strength=effort/Math.max(.6,brace);c.invA=ia;c.invB=ib
 return hold
}
function attached(c){
 const {a,b,arm,G}=c
 return arm.grab===G&&a.alive&&b.alive&&a.duel&&b.duel&&!a.ragdoll&&!b.ragdoll
}
export function resolveGrips(h){
 // Read every velocity before applying any grip. Otherwise alternating
 // hands see different relative speeds, especially on reciprocal holds.
 for(let i=0;i<count;i++){
   const c=pending[i],{a,b,G}=c
   c.active=attached(c)
   if(!c.active)continue
   const dx=b.vel.x-a.vel.x,dz=b.vel.z-a.vel.z
   const ramp=Math.min(1,G.age/.106)
   const soft=.26+.74*ramp*ramp*(3-2*ramp)
   const k=c.strength*soft
   const damp=222
   const fx=G.rx*1390-dx*damp,fz=G.rz*1390-dz*damp
   const scale=k*h*Math.min(1,630/Math.max(.01,Math.hypot(fx,fz)))/(1+h*k*damp*(c.invA+c.invB))
   c.ix=fx*scale;c.iz=fz*scale;c.j=Math.hypot(c.ix,c.iz)
 }
 for(let i=0;i<count;i++){
   const c=pending[i]
   if(!c.active)continue
   const {a,b}=c
   let total=0
   for(let j=0;j<count;j++){
     const d=pending[j]
     if(d.active&&(a===d.a&&b===d.b||a===d.b&&b===d.a))total+=d.j
   }
   const share=Math.min(1,780*h/Math.max(.00001,total))
   const ix=c.ix*share,iz=c.iz*share,j=c.j*share
   for(let side=0;side<2;side++){
     const f=side?b:a,k=side?c.invB:-c.invA,m=f.duel
     m.heldUntil=.07
     if(j<1e-6)continue
     respond(f,ix*k,iz*k,j,h,.32)
     m.spin=Math.max(-4,Math.min(4,m.spin+((c.z-f.pos.z)*ix-(c.x-f.pos.x)*iz)*k*2.35))
     m.press=Math.max(m.press||0,sat(j/(h*850)))
   }
 }
 for(let i=0;i<count;i++){
   const c=pending[i];c.a=c.b=c.arm=c.G=null
 }
 count=0
}
// A short, interruptible shoulder check. Keep its target through the
// compression phase. If the other body moves out, the extension misses.
const sat=x=>Math.min(1,Math.max(0,x));
function upright(f){
 return f.alive&&f.duel?.grounded&&!f.ragdoll&&!f.rec&&!f.pin&&!f.climb&&
  !(f.duel.heldUntil>0)&&!f.wrestler&&!f.grabMode&&!f.offG?.grab&&!(f.kickT>=0)&&!f.throwHold&&!(f.throwT>=0);
}
export function checkSpace(f,list,h,now,brace,sound,retreat){
 const m=f.duel;
 m.crowdPush=0;
 const ready=upright(f)&&f.sword&&!f.sword.free&&!f.sword.stuck&&
    f.sword.def.kind!=='fist'&&f.stagger<.08&&!f.commit&&!f.thrust;
 const intent=f.isPlayer?brace:!f.remote&&!f.dummy&&f.ai?.target&&f.ai.phase!=='windup';
 if(!intent)m.latched=false;
 if(!ready){m.check=null;return}
 if(!m.check&&intent&&!m.latched&&now>=(m.checkAgain||0)&&f.stamina>16){
  let target=null,r=1.135;
  for(const t of list){
   if(t===f||!upright(t)||Math.abs(t.pos.y-f.pos.y)>.31||(!f.isPlayer&&t!==f.ai.target))continue;
   const x=t.pos.x-f.pos.x,z=t.pos.z-f.pos.z,d=Math.hypot(x,z);
   if(d>=r||x*m.front.x+z*m.front.z<.79*d)continue;
   if(!f.isPlayer&&(d>1.105||m.near<.32||t.vel.dot(m.front)>.58||f.stamina<32||t.duel.check))continue;
   r=d;target=t;
  }
  if(target){
   m.bumpTries=(m.bumpTries||0)+1;m.check={target,start:now};m.checkAgain=now+(f.isPlayer?.74:2.1);
   m.latched=!!f.isPlayer;f.useStamina(8);
  }
 }
 const c=m.check;if(!c)return;
 const t=c.target,time=now-c.start;
 // Stop tracking a departing opponent. Keep the original cooldown and
 // latch so returning to range cannot replay the same press.
 if(time>.39||!upright(t)||!list.includes(t)||(!c.done&&(
    (f.isPlayer&&retreat)||Math.abs(f.pos.y-t.pos.y)>.31||
    Math.hypot(f.pos.x-t.pos.x,f.pos.z-t.pos.z)>1.19))){m.check=null;return}
 // Unload immediately after contact. A finished check must not keep
 // pulling the hand along with the other body.
 const drive=time<.09?-.36*Math.sin(Math.PI*time/.09):Math.sin(Math.PI*sat((time-.09)/.30));
 m.crowdPush=c.done?c.amount*(1-sat((now-c.release)/.135))**2:drive;
 if(c.done||time<.13||time>.344)return;
 const dx=t.pos.x-f.pos.x,dz=t.pos.z-f.pos.z,d=Math.hypot(dx,dz);
 if(d<.01||d>.87+.16*m.crowdPush||Math.abs(t.pos.y-f.pos.y)>.31)return;
 const x=dx/d,z=dz/d;
 if(x*m.front.x+z*m.front.z<.74)return;
 // Do not let a remote target complete a check. Test a rounded
 // contact volume around the grip against the current upper body.
 const g=f.sword.H;
 const dy=Math.max(0,Math.abs(g.y-t.chest.y)-.16);
 if((g.x-t.chest.x)**2+(g.z-t.chest.z)**2+dy*dy>.343**2)return;
 c.done=true;c.endPoint=t.chest.clone();c.release=now;c.amount=m.crowdPush;m.bumps=(m.bumps||0)+1;
 const ia=inverse(f,-x,-z),ib=inverse(t,x,z);
 const pace=sat(((f.vel.x-t.vel.x)*x+(f.vel.z-t.vel.z)*z)*.4);
 const j=(2.38+.66*pace)*(.73+.27*sat(f.stamina/42))/(ia+ib);
 respond(f,-x*j*ia,-z*j*ia,j,h);
 respond(t,x*j*ib,z*j*ib,j,h);
 if(!f.isPlayer&&f.ai){
   f.ai.peel=Math.sign(f.ai.clearance)||f.ai.strafe||1;
   f.ai.exitUntil=now+.58;f.ai.exitAgain=now+.95;
 }

 t.duel.compress=Math.max(.56,t.duel.compress||0);
 t.duel.recover=Math.max(.19,t.duel.recover);
 t.duel.spin+=2.6*(x*t.duel.side.x+z*t.duel.side.z);
 sound(t.chest,.53+pace*.24);
}

// Revisit only connected contacts after the first collision pass. Project
// residual closing speed without replaying hits or charging stamina again.
const pairs=[],touched=new Set();
function projectWall(f,boundary){
 const x=f.pos.x,z=f.pos.z;
 boundary(f);
 const dx=f.pos.x-x,dz=f.pos.z-z,d=Math.hypot(dx,dz);
 if(d<1e-7)return false;
 f.duel.wx=dx/d;f.duel.wz=dz/d;
 return true;
}
export function settleContacts(boundary){
 const n=pairs.length;
 if(!n)return;
 // Record the wall normal from actual blocked movement. A fighter
 // pressed against masonry cannot take half a correction into the wall.
 let blocked=false,chain=false;
 for(const f of touched){
   const m=f.duel;
   m.wx=m.wz=0;
   if(m.contacts>1)chain=true;
   if(projectWall(f,boundary))blocked=true;
 }
 const passes=chain?Math.min(10,2+n/2):blocked?3:0;
 for(let pass=0;pass<passes;pass++){
   let active=false;
   for(let j=0;j<n;j+=2){
     const i=pass%2?j:n-2-j,a=pairs[i],b=pairs[i+1],A=a.duel,B=b.duel;
     const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz);
     const x=d>1e-6?dx/d:1,z=d>1e-6?dz/d:0;
     const gap=closeHold(a)||closeHold(b)?.565:Math.max(.597,extent(a,x,z)+extent(b,-x,-z));
     if(d>gap)continue;
     const over=Math.min(.016,Math.max(0,gap-d-.006)*.35);
     const stop=Math.max(0,(a.vel.x-b.vel.x)*x+(a.vel.z-b.vel.z)*z);
     if(over<.0002&&stop<.005)continue;
     active=true;
     const wa=Math.max(0,A.wx*x+A.wz*z),wb=Math.max(0,-B.wx*x-B.wz*z);
     const ia=inverse(a,-x,-z),ib=inverse(b,x,z);
     const denom=ia*(1-wa*wa)+ib*(1-wb*wb);
     if(denom<.00001)continue;
     const ax=(x-A.wx*wa)*ia/denom,az=(z-A.wz*wa)*ia/denom;
     const bx=(x+B.wx*wb)*ib/denom,bz=(z+B.wz*wb)*ib/denom;
     const k=1/Math.max(1,Math.hypot(ax,az),Math.hypot(bx,bz));
     a.pos.x-=ax*over*k;a.pos.z-=az*over*k;
     b.pos.x+=bx*over*k;b.pos.z+=bz*over*k;
     a.vel.x-=ax*stop*k;a.vel.z-=az*stop*k;
     b.vel.x+=bx*stop*k;b.vel.z+=bz*stop*k;
   }
   if(!active)break;
   for(const f of touched)projectWall(f,boundary);
 }
 for(const f of touched)f.duel.contacts=0;
 pairs.length=0;touched.clear();
}

// Convert the blocked part of travel into a brief shoulder/hip response.
// Motion parallel to the obstacle remains under player control.
export function wallLoad(f,dx,dz){
 const m=f.duel,d=Math.hypot(dx,dz);
 if(!m||d<1e-6||d>.27)return;
 const x=dx/d,z=dz/d,into=-(f.vel.x*x+f.vel.z*z);
 if(into<=0)return;
 f.vel.x+=x*into;f.vel.z+=z*into;
 const press=Math.min(1,into*.32);
 if(into>.8){
   m.recover=Math.max(m.recover,.19*press);
   m.compress=Math.max(m.compress||0,press*.7);
   m.ribs.v.x+=x*press*.9;m.ribs.v.z+=z*press*.9;
   m.spin+=press*(m.side.x*x+m.side.z*z);
   f.balV.x-=x*press*.85;f.balV.z-=z*press*.85;
 }
}

// A downed torso can span several joints. Resolve the deepest contact
// once per standing fighter, keeping a shared movement budget for piles.
export function groundContact(f,r,radii,trunk){
 let hit=false,depth=0,x=0,z=0;
 for(const n of r.names){
   const p=r.P[n],radius=radii[n]||.055,y=p.y-f.pos.y;
   if(y< -radius||y>.75)continue;
   const dx=p.x-f.pos.x,dz=p.z-f.pos.z,d=Math.hypot(dx,dz);
   const overlap=.22+radius-d;
   if(overlap<=0)continue;
   const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;
   const step=Math.min(.025,overlap*.5),q=r.Q[n];
   p.x+=nx*step;p.z+=nz*step;q.x+=nx*step;q.z+=nz*step;
   hit=true;
   if(trunk[n]&&y<.42&&overlap>depth){depth=overlap;x=nx;z=nz}
 }
 if(depth>0){
   const used=f._bodyContact||0,step=Math.min(.026-used,depth*.45);
   f.pos.x-=x*step;f.pos.z-=z*step;f._bodyContact=used+step;
   const into=Math.max(0,f.vel.x*x+f.vel.z*z);
   f.vel.x-=x*into*.5;f.vel.z-=z*into*.5;
 }
 return hit;
}

// Verlet stores velocity as P-Q. Move both samples during depenetration,
// then remove only closing speed, so overlap cannot launch either body.
export function settleBodies(A,B,radii){
 let hit=false;
 for(const a of A.names){
   const p=A.P[a],q=A.Q[a],ra=radii[a]||.055;
   for(const b of B.names){
     const u=B.P[b],dx=u.x-p.x,dy=u.y-p.y,dz=u.z-p.z;
     const r=ra+(radii[b]||.055),d2=dx*dx+dy*dy+dz*dz;
     if(d2>=r*r)continue;
     const v=B.Q[b],d=Math.sqrt(d2);
     const x=d>1e-6?dx/d:1,y=d>1e-6?dy/d:0,z=d>1e-6?dz/d:0;
     const step=Math.min(.022,(r-d)*.5);
     const approach=(p.x-q.x-u.x+v.x)*x+(p.y-q.y-u.y+v.y)*y+(p.z-q.z-u.z+v.z)*z;
     const back=step-Math.max(0,approach)*.5;
     p.x-=x*step;p.y-=y*step;p.z-=z*step;
     u.x+=x*step;u.y+=y*step;u.z+=z*step;
     q.x-=x*back;q.y-=y*back;q.z-=z*back;
     v.x+=x*back;v.y+=y*back;v.z+=z*back;
     if(r-d>.015)hit=true;
   }
 }
 return hit;
}
