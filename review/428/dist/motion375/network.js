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
