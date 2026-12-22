// One mass-weighted root contact per pair. The torso absorbs a share of
// the velocity change and can pull the support point outside the stance.
function respond(f,x,z,j,h){
 const m=f.duel;
 f.vel.x+=x;f.vel.z+=z;
 m.ribs.v.x+=x*.66;m.ribs.v.z+=z*.66;
 const turn=x*m.side.x+z*m.side.z;
 m.spin=Math.max(-5,Math.min(5,m.spin+turn*.78));
 const lean=.57/Math.max(.4,m.traction);
 f.balV.x+=x*lean;f.balV.z+=z*lean;
 m.press=Math.min(1,j/(h*650));
 if(j>180*h)f.useStamina(m.press*4*h);
 if(x*x+z*z>.45)m.recover=Math.max(.16,m.recover);
}
export function solveContact(a,b,h){
 const A=a.duel,B=b.duel,dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z;
 if(dx*dx+dz*dz>1.21||Math.abs(a.pos.y-b.pos.y)>1.4)return;
 const d=Math.hypot(dx,dz),nx=d>1e-5?dx/d:1,nz=d>1e-5?dz/d:0;
 const chest=(A.ribs.x.x-B.ribs.x.x)*nx+(A.ribs.x.z-B.ribs.x.z)*nz;
 const depth=Math.max(.626,.587+Math.min(.21,chest))-d;
 if(depth<0)return;
 const ia=1/(A.mass+A.held),ib=1/(B.mass+B.held);
 const vx=a.vel.x-b.vel.x,vz=a.vel.z-b.vel.z;
 const normal=vx*nx+vz*nz,tangent=vz*nx-vx*nz;
 // Inelastic collision with compliant overlap. No spring energy on separation.
 const j=Math.max(0,normal/(ia+ib));
 const friction=Math.min(.32*j,Math.abs(tangent)/(ia+ib))*Math.sign(tangent);
 if(j>0){
   const x=j*nx-friction*nz,z=j*nz+friction*nx;
   respond(a,-x*ia,-z*ia,j,h);respond(b,x*ib,z*ib,j,h);
 }
 const correction=Math.min(.035,Math.max(0,depth-.003)*(1-Math.exp(-65*h)));
 const wa=ia/(.4+A.traction),wb=ib/(.4+B.traction);
 const first=correction*wa/(wa+wb);
 a.pos.x-=nx*first;a.pos.z-=nz*first;
 b.pos.x+=nx*(correction-first);b.pos.z+=nz*(correction-first);
}
