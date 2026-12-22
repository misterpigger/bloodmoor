import {loadInjury} from './effort.js';
// Reduced-order soft tissue. The articulated skeleton supplies the deep
// boundary. Each contact carries a damped core, surface and displaced rim.
// Distances here are in game units. Geometry stays shared across fighters.
import {Vector3,Vector4} from 'three';
const sat=x=>Math.min(1,Math.max(0,x)), limit=4;
const slots=()=>({value:Array.from({length:limit},()=>new Vector4())});
export function tissueUniforms(){
  return {uSites:{value:0},uCenter:slots(),uInward:slots(),uAlong:slots(),uShape:slots()};
}
export function tissueShader(shader){
  // Bind space keeps pressure attached through skinning and ragdoll transitions.
  shader.vertexShader=`
    uniform int uSites;
    uniform vec4 uCenter[4],uInward[4],uAlong[4],uShape[4];
    varying vec3 vBind;varying vec3 vWPb;
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    vec3 warp=vec3(0.);
    for(int j=0;j<4;j++){
      if(j>=uSites)break;
      vec3 n=uInward[j].xyz,a=uAlong[j].xyz,b=cross(n,a);
      vec3 delta=position-uCenter[j].xyz;
      vec3 local=vec3(dot(delta,a),dot(delta,b),dot(delta,n));
      vec3 invR=vec3(uAlong[j].w,uCenter[j].w,uCenter[j].w*1.35);
      vec3 q=local*invR;
      float rr=dot(q,q);
      if(rr>=1.)continue;
      float w=1.-rr, w2=w*w, depth=uInward[j].w;
      vec4 params=uShape[j];
      float radial=4.*params.x;
      // Ring rises around compression, then relaxes into persistent swelling.
      float rise=radial*rr-depth;
      vec3 normalShift=n*rise;
      vec3 shear=b*(params.y*q.y+params.z)+a*(params.w*q.x);
      warp+=w2*(normalShift+shear);
      vec3 g=2.*(w2*radial-2.*w*rise)*(q.x*invR.x*a+q.y*invR.y*b);
      objectNormal-=g*max(0.,dot(normal,n));
    }
    objectNormal=normalize(objectNormal);
  `).replace('#include <begin_vertex>',`#include <begin_vertex>
    vBind=position;
    transformed+=warp*min(1.,.026/max(.00001,length(warp)));
  `).replace('#include <project_vertex>',`#include <project_vertex>
    vWPb=(modelMatrix*vec4(transformed,1.0)).xyz;`);
}
function state(){
  return {fields:[],guard:0,active:0,power:1,core:0,turn:0,peak:0,
    armL:0,armR:0,legL:0,legR:0,torso:0,head:0,neck:0,
    foreL:0,foreR:0,shinL:0,shinR:0,side:0};
}
// A held impact can briefly load the limb without creating a wound.
export function transmitLoad(f,c,load){
  if(load<=.16||f.undead==='skel')return;
  const t=f.tissue??=state();
  loadInjury(f,c,load*.36,"bruise");
  t[c.zone]=Math.max(t[c.zone],.52*sat((load-.16)/.84));
}
export function tissueHit(f,c,p,normal,axis,dmg,kind,bind,matrix,scale){
  if(f.undead==='skel'||!Number.isFinite(dmg)||dmg<=0)return;
  const t=f.tissue??=state(),z=c.zone,bruise=kind==='bruise',cut=kind==='cut';
  const force=sat(dmg/36),severity=force*(bruise?.48:cut?.79:.87);
  loadInjury(f,c,severity,kind);
  t[z]=sat(t[z]+severity*(1-t[z]*.65));
  const side=z.endsWith('L')?'L':'R';
  if(c.ba.endsWith('ForeArm'))t['fore'+side]=sat(t['fore'+side]+severity);
  if(c.ba.endsWith('Leg')&&!c.ba.includes('Up'))t['shin'+side]=sat(t['shin'+side]+severity);
  if(z==='torso')t.side=Math.max(-1,Math.min(1,t.side+severity*f.right(new Vector3()).dot(normal)));
  if(!bind||!scale)return;
  const n=normal.clone().transformDirection(matrix),a=axis.clone().transformDirection(matrix);
  a.addScaledVector(n,-a.dot(n));
  if(a.lengthSq()<.001)a.crossVectors(n,Math.abs(n.y)<.8?new Vector3(0,1,0):new Vector3(1,0,0));
  a.normalize();
  const radius=Math.min(c.r*1.31,(bruise?.125:cut?.082:.064)*(.74+.46*force));
  const len=cut?Math.min(.205,.09+.125*force):radius;
  const fields=t.fields;
  let index=fields.findIndex(q=>q.c===c&&q.p.distanceToSquared(bind)<(.045*scale)**2);
  if(index<0&&fields.length===limit){
    index=0;
    for(let i=1;i<limit;i++)if(fields[i].age>fields[index].age)index=i;
  }
  const old=index<0?null:fields.splice(index,1)[0];
  if(old?.mesh)old.mesh.position.copy(old.origin);
  const inverse=f.bones[c.ba].matrixWorld.clone().invert();
  const local=normal.clone().transformDirection(inverse);
  const center=p.clone().applyMatrix4(inverse);
  const tangent=axis.clone().transformDirection(inverse);
  tangent.addScaledVector(local,-local.dot(tangent)).normalize();
  const neighbors=c.sites??=[];
  if(old){const list=old.c.sites;list.splice(list.indexOf(old),1)}
  // Adjacent contacts share a fraction of displacement, not gameplay damage.
  for(const other of neighbors){
    const dist=other.p.distanceTo(bind)/scale;
    if(dist>=radius+other.radius)continue;
    other.vc+=.18*force*(1-dist/(radius+other.radius));other.atRest=false;other.age=0;
  }
  const q={c,n,a,strain:0,center,tangent,world:p.clone(),line:axis.clone(),out:normal.clone(),p:bind.clone(),scale,radius,len,age:0,force,cut,bruise,
    local:local.divideScalar(f.bones[c.ba].matrixWorld.getMaxScaleOnAxis()||1),
    skin:0,core:0,rim:0,v:force*(bruise?1.32:.76),vc:force*.38,vr:0,
    depth:0,bulge:0,opening:0,atRest:false};
  fields.push(q);neighbors.push(q);
  return q;
}

export function attachMark(q,m){
  if(!q)return;
  q.mesh=m;q.origin=m.position.clone();
}
function integrate(q,dt){
  if(q.atRest)return;
  q.age+=dt;
  for(let left=Math.min(dt,.08);left>1e-7;){
    const h=Math.min(left,1/120);left-=h;
    const link=(q.skin-q.core)*780;
    q.v+=h*(-350*q.skin-link-38*q.v);
    q.vc+=h*(.57*link-565*q.core-29*q.vc);
    q.vr+=h*(690*(.65*q.core+.26*q.skin-q.rim)-32*q.vr);
    q.skin+=h*q.v;q.core+=h*q.vc;q.rim+=h*q.vr;
  }
  const settle=sat(q.age*3);
  q.depth=Math.min(.021,Math.max(-.002,q.skin+(q.bruise?0:.002)*q.force*settle));
  q.bulge=Math.min(.014,Math.max(0,q.rim+q.force*settle*(q.bruise?.011:.006)));
  q.opening=(q.cut?.014:q.bruise?.002:.004)*q.force*(.7+.3*settle);
  if(q.age>.75)q.atRest=true;
}
// Evaluate the same pressure profile at the nearest point of contact.
// Coarse rejection is particularly important for multi-fighter modes.
const offset=new Vector3();
export function tissueOffset(c,point){
  let shift=0;
  for(const q of c.sites){
    offset.subVectors(point,q.world);
    const d2=offset.lengthSq();
    if(d2>q.len*q.len+.012)continue;
    const z=offset.dot(q.out);
    if(z<-.045||z>.105)continue;
    const x=offset.dot(q.line);
    const rr=x*x/(q.len*q.len)+Math.max(0,d2-x*x-z*z)/(q.radius*q.radius);
    if(rr<1)shift+=(1-rr)**2*(4*(q.bulge+.003*q.strain)*rr-q.depth);
  }
  return Math.min(.009,Math.max(-.014,shift));
}
export function renderTissue(f,u,distance2){
  const t=f.tissue;
  if(!t||!u.uSites)return;

  const lod=sat((196-distance2)/96);
  let count=0;
  for(const q of t.fields){

    t.peak=Math.max(t.peak,q.depth);
    if(!lod&&q.mesh?.parent)q.mesh.position.copy(q.origin);
    if(f.detached.has(q.c.ba)||!lod)continue;
    const j=count++,s=q.scale*lod;
    u.uCenter.value[j].copy(q.p).w=1/(q.radius*q.scale);
    u.uInward.value[j].copy(q.n).w=q.depth*s;
    u.uAlong.value[j].copy(q.a).w=1/(q.len*q.scale);
    u.uShape.value[j].set((q.bulge+.003*q.strain)*s,q.opening*(1+.28*q.strain)*s,0,(q.core*.32-.004*q.strain)*s);
    if(q.mesh?.parent)q.mesh.position.copy(q.origin).addScaledVector(q.local,-q.depth*lod);
  }
  u.uSites.value=count;
}
// Transient guarding fades. Persistent limits follow existing limb health,
// including its recovery, without charging full damage a second time.
export function injuryStep(f,h){
  const t=f.tissue;
  if(!t)return;
  for(const q of t.fields){
    if(f.detached.has(q.c.ba))continue;
    if(!q.atRest)integrate(q,h);
    // Re-load settled tissue with the actual step and shoulder cycle.
    // The leg accepts weight only during support, including on a slope.
    const z=q.c.zone,m=f.duel;
    let load=0;
    if(m&&f.alive&&!f.ragdoll){
      if(z.startsWith('leg')){
        const foot=m.feet[z==='legR'?1:0];
        if(foot.phase===1&&foot.supported)load=m.traction;
      }else if(z.startsWith('arm'))load=f.effort?.[z.endsWith('L')?'L':'R'][q.c.ba.endsWith('ForeArm')?'grip':'upper'].load||0;
      else if(z==='torso')load=Math.abs(m.torsion||0)+.16*Math.sin(m.breath||0);
    }
    q.strain+=(Math.max(-.2,Math.min(1,load))-q.strain)*(1-Math.exp(-h*17));
    if(f.alive){
      const world=f.bones[q.c.ba].matrixWorld;
      q.world.copy(q.center).applyMatrix4(world);
      q.line.copy(q.tangent).transformDirection(world);
      q.out.copy(q.local).transformDirection(world);
    }
  }
  if(!f.alive)return;
  const decay=Math.exp(-h*.39);
  t.armL*=decay;t.armR*=decay;t.legL*=decay;t.legR*=decay;
  t.neck*=decay;t.head*=decay;t.torso*=Math.exp(-h*.17);t.side*=decay;
  const main=f.mainArm==='L'?'L':'R',off=main==='L'?'R':'L';
  const hurt=f.limbF('arm'+main),support=sat(f.limbF('arm'+off)+.46*t['arm'+off])*(f.offW||0);
  const arm=t['arm'+main],fore=t['fore'+main]*hurt;
  const alpha=1-Math.exp(-h*12);
  t.active+=((f.commit||f.thrust?1:0)-t.active)*alpha;
  t.guard+=(sat(.44*hurt+.36*arm+.28*support+.14*t.torso+.92*(f.effort?.guard||0))-t.guard)*alpha;
  t.power+=((1-.09*fore-.065*arm-.12*support)*(f.effort?.grip??1)-t.power)*alpha;
  t.core+=(sat(t.torso*.48+(f.effort?.core||0)+t.neck*.26+t.head*.16)-t.core)*alpha;
  t.turn+=(t.side-t.turn)*alpha;
  t.left=sat(.6*(1-(f.effort?.L.thigh.limit??1))+.55*f.limbF('legL')+.35*t.legL);
  t.right=sat(.6*(1-(f.effort?.R.thigh.limit??1))+.55*f.limbF('legR')+.35*t.legR);
}
export function guardInjury(f,target,guide){
  const t=f.tissue;
  if(!t||f.throwHold||f.throwT>=0||f.rec||f.pin||f.sword.stuck||f.sword.def.kind==='fist')return;
  // No discontinuity in the target when the attack button changes.
  const sag=t.guard*(1-.54*t.active);
  target.y-=.135*sag;
  target.addScaledVector(f.fwd(direction),-.047*t.guard);
  guide.y-=.103*sag;guide.normalize();
}
const direction=new Vector3();
