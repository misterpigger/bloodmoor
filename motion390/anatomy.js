const trialParams=new URLSearchParams(location.search);
const trial=(key,a,b,c)=>trialParams.get('v_'+key)==='A'?a:trialParams.get('v_'+key)==='C'?c:b;
// Bind-space contours in metres. Both skin and pattern pieces use this map
// before generating fitted shells. Preserve the bind transforms and UVs.
import {Vector3} from 'three';
const saturate=x=>Math.max(0,Math.min(1,x));
function ramp(a,b,x){const t=saturate((x-a)/(b-a));return t*t*(3-2*t)}
function dome(x,c,r){const v=saturate(1-((x-c)/r)**2);return v*v}
const frames={
 A:[1,1,1],          // thorax, arms, legs
 B:[.62,.75,.66],
 C:[.85,.89,.92],
 D:[.63,.65,.79]
};
function shape(out,x,y,z,frame){
 const [t,a,l]=frame,u=Math.abs(x),side=Math.sign(x),d=z-.02;
 const trunk=1-ramp(.14,.306,u),upper=ramp(.97,1.27,y)*(1-ramp(1.44,1.555,y));
 const front=ramp(.01,.1,d),rear=ramp(-.005,-.09,d);
 const rib=trunk*upper*t,waist=dome(y,1.088,.14)*trunk;
 const pec=dome(y,1.353,.15)*dome(u,.092,.103);
 const blade=dome(y,1.385,.186)*dome(u,.096,.112);
 let dx=x*(trial("player",.035,.072,.126)*rib-trial("player",.012,.03,.048)*waist),dy=0;
 let dz=d*(rib*.032-.026*waist)+t*(.005*pec*front-.006*blade*rear);
 // From the nape into the acromion. Keep the throat and face clear.
 const neck=(1-ramp(.074,.131,u))*dome(y,1.504,.088)*(1-ramp(.08,.121,d));
 dx+=.055*x*neck*t;dz+=.036*d*neck*t;
 const ridge=dome(u,.144,.136)*dome(y,1.496,.104);
 dy+=t*ridge*.005;
 // Round the cap and taper the flexors to the actual elbow and wrist.
 const arm=ramp(.13,.236,u)*dome(y,1.44,.218)*a;
 const cap=dome(u,.235,.133),bicep=dome(u,.334,.121),fore=dome(u,.541,.145);
 const swell=trial("player",.76,1,1.31)*arm*(.072*cap+.060*bicep+.058*fore);
 dy+=(y-1.446)*swell+.002*arm*cap;
 dz+=d*swell;dx+=side*.002*arm*cap;
 // Preserve inside clearance at the knee, add volume over the outer
 // thigh, calf and seat. No rescaling of the ankle or foot.
 const leg=l*(1-ramp(.94,1.06,y))*ramp(.008,.066,u);
 const thigh=dome(y,.725,.254)*(1-.43*ramp(.68,.82,y)),calf=dome(y,.341,.198),seat=dome(y,.952,.157);
 const outside=ramp(-.025,.063,u-.1);
 dx+=side*leg*((u-.106)*(.037*thigh+.084*calf)*(.41+.59*outside)+-.002*outside*seat);
 dz+=leg*((z-.009)*(.075*thigh+.066*calf)+.004*front*thigh-rear*(.004*calf+.007*seat));
 return out.set(x+dx,y+dy,z+dz);
}
const p=new Vector3(),i=new Vector3(),j=new Vector3(),k=new Vector3(),n=new Vector3(),q=new Vector3();
export function contour(g,id){
 if(g.userData.contoured)return;
 const P=g.attributes.position,N=g.attributes.normal,F=frames[id]||frames.A;
 const h=.0005;
 for(let v=0;v<P.count;v++){
   const x=P.getX(v),y=P.getY(v),z=P.getZ(v);
   if(y<.115||y>1.591||Math.abs(x)>.704)continue;
   shape(p,x,y,z,F);
   if(N){
    // Inverse transpose via cofactors preserves the authored split normals.
    shape(i,x+h,y,z,F).sub(p);shape(j,x,y+h,z,F).sub(p);shape(k,x,y,z+h,F).sub(p);
    n.crossVectors(j,k).multiplyScalar(N.getX(v)).addScaledVector(q.crossVectors(k,i),N.getY(v)).addScaledVector(q.crossVectors(i,j),N.getZ(v)).normalize();
    N.setXYZ(v,n.x,n.y,n.z);
   }
   P.setXYZ(v,p.x,p.y,p.z);
 }
 if(N)N.needsUpdate=true;
 P.needsUpdate=true;g.userData.contoured=true;g.computeBoundingBox();g.computeBoundingSphere();
}
