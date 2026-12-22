// Q only opens the grip. Sample both ends after constraint resolution.
// The short time constant rejects a single solver correction without
// remembering the peak of an earlier swing after it has already stopped.
export function sampleRelease(f,s,h){
 let a=f.releaseSample;
 if(a?.item!==s){
   f.releaseSample={item:s,hand:s.Hv.clone(),tip:s.tipVel.clone()};
   return;
 }
 const blend=1-Math.exp(-h*66);
 a.hand.lerp(s.Hv,blend);a.tip.lerp(s.tipVel,blend);
}
export function momentum(f,s){
 const a=f.releaseSample;
 const hand=(a?.item===s?a.hand:s.Hv).clone().lerp(s.Hv,.32);
 const tip=(a?.item===s?a.tip:s.tipVel).clone().lerp(s.tipVel,.32);
 const axis=s.axis,len=Math.max(.02,s.len);
 // Axial differences are constraint stretch, never a source of spin.
 const spin=hand.clone().crossVectors(axis,tip.sub(hand)).multiplyScalar(1/len).clampLength(0,25);
 const radial=axis.clone().multiplyScalar(s.rb?s.comY:.5*len);
 if(s.rb)radial.addScaledVector(s.edge,s.comX);
 const v=radial.crossVectors(spin,radial).add(hand).clampLength(0,19);
 return {v,spin,hand};
}
export function detach(s,m,h){
 if(s.rb){
   s.v.copy(m.v);s.w.copy(m.spin);
   s.rb.setLinvel(s.v,true);s.rb.setAngvel(s.w,true);
 }else{
   const half=m.spin.clone().cross(s.axis).multiplyScalar(.5*s.len);
   s.Hp.copy(s.H).addScaledVector(m.v,-h).addScaledVector(half,h);
   s.Tp.copy(s.T).addScaledVector(m.v,-h).addScaledVector(half,-h);
 }
}
