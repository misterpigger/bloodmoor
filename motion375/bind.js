// The normal points from B to A. Sweep the two material points back
// by one substep so a fast crossing can be caught on the entry side.
const pairs=new WeakMap()
export function encounter(a,b,n,v,time,h,d,solver=false){
 let p=pairs.get(a)?.get(b)
 const fresh=!p||time<p.time||time-p.time>.039
 let speed=-v.dot(n)
 if(!solver){
   const vv=v.lengthSq(),along=-speed*d
   if(d>.05||fresh&&along>0&&along<h*vv){
     if(!fresh||along<=0||vv<1e-8)return null
     const back=Math.min(h,along/vv)
     if(d*d-back*(2*along-back*vv)>.0025)return null
     // A resting overlap leaving the contact shell isn't a second impact.
     if(d*d-h*(2*along-h*vv)<=.0025){
       if(d>.05)return null
     }else{
       const enter=(along+Math.sqrt(Math.max(0,along*along-vv*(d*d-.0025))))/vv
       n.multiplyScalar(d).addScaledVector(v,-enter).normalize()
       speed=-v.dot(n)
     }
   }
 }
 if(!p){
   p={beat:-Infinity,blocked:false}
   for(const [x,y] of [[a,b],[b,a]]){
     if(!pairs.has(x))pairs.set(x,new WeakMap())
     pairs.get(x).set(y,p)
   }
 }
 if(fresh){p.blocked=false;p.peak=0}
 p.time=time
 p.speed=speed
 p.impact=speed>1.45&&time-p.beat>.085&&(fresh||speed>Math.max(2.5,p.peak+1.25))
 if(p.impact){p.beat=time;p.peak=speed}
 return p
}

// A short deflection follows the contact plane, then yields to the
// player's new input. The angular component vanishes for an axial load.
export function loadArm(f,n,j,along){
 const m=f.duel
 if(!m||!f.sword||f.throwHold||f.throwT>=0)return
 const axis=f.sword.axis,k=j*(.27+.73*along)*(1-.4*f.guardW())*(1.15-.24*m.traction)
 m.flexV.addScaledVector(n,k).addScaledVector(axis,-n.dot(axis)*k).clampLength(0,13)
 const x=f.sword.H.x-f.chest.x+along*axis.x*f.sword.len
 const z=f.sword.H.z-f.chest.z+along*axis.z*f.sword.len
 m.spin=Math.max(-6,Math.min(6,m.spin+.55*k*(z*n.x-x*n.z)))
}
export function bendGuide(f,g){
 const m=f.duel
 if(!m||f.throwHold||f.throwT>=0||f.sword?.stuck||f.sword?.def.kind==='fist')return
 g.addScaledVector(m.flex,1).normalize()
}
