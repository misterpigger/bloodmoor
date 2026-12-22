// Root-relative placements keep step height intact on stairs and moving decks.
// Guests interpolate the host's stance without applying a second impulse.
const fields=['turn','coil','twist','roll','rise','torsion','frame','arc','extend','elevation','strokeLoad'];
const size=1+fields.length+9+2+14;
export function packPose(m,p){
 if(!m?.gaitFront)return null;
 const v=[m.grounded?1:0];
 const put=x=>v.push(Math.round((x||0)*1000));
 for(const k of fields)put(m[k]);
 for(const n of m.nodes){put(n.x.x);put(n.x.y);put(n.x.z)}
 put(m.gaitFront.x);put(m.gaitFront.z);
 for(const a of m.feet){
  put(a.p.x-p.x);put(a.p.y-p.y);put(a.p.z-p.z);
  put(a.heading.x);put(a.heading.z);put(a.pitch);put(a.lift);
 }
 return v;
}
export function readPose(f,prev,v,t,Motor){
 if(!v||v.length!==size||!f.alive||f.ragdoll){f.duel=null;return}
 if(!prev||prev.length!==size)prev=v;
 const m=f.duel??=new Motor(f);
 m.grounded=!!v[0];
 // (Build 331) a guest never runs footController, so it has no gait of its own: every use of m.gait threw and the friend's picture stopped.
 // Work the same two weights out from how fast he is going.
 const sp=Math.hypot(f.vel?.x||0,f.vel?.z||0),ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
 const g=m.gait??={count:2,sway:0,drop:0};g.onFeet=m.grounded;g.running=ss(1.95,3.32,sp);g.stride=ss(.08,1.22,sp);
 let i=1;
 const get=()=>{const j=i++;return (prev[j]+t*(v[j]-prev[j]))*.001};
 for(const k of fields)m[k]=get();
 for(const n of m.nodes)n.x.set(get(),get(),get());
 (m.gaitFront??=m.front.clone()).set(get(),0,get()).normalize();
 (m.gaitSide??=m.side.clone()).set(-m.gaitFront.z,0,m.gaitFront.x);
 for(const a of m.feet){
  a.p.set(get(),get(),get()).add(f.pos);
  (a.heading??=m.front.clone()).set(get(),0,get()).normalize();
  a.pitch=get();a.lift=get();
 }
}
