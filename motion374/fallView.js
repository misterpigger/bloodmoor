// A body between the lens and a fallen fighter should not force the
// camera into the ground. Keep the existing side wherever possible.
export function fallView(f,others,origin,offset,blocked){
 const len=Math.hypot(offset.x,offset.z)
 if(len<.1)return
 const x=offset.x/len,z=offset.z/len
 let score=-Infinity,dx=x,dz=z
 for(const angle of [0,.71,-.71,1.35,-1.35,2.1,-2.1,Math.PI]){
   const c=Math.cos(angle),s=Math.sin(angle)
   const u=x*c-z*s,v=x*s+z*c
   let room=1
   for(let i=1;i<=8;i++){
     const d=i*len/8
     if(blocked(origin.x+u*d,origin.y+.4+(f.alive?1.1:1.6)*i/8,origin.z+v*d)){
       room=(i-1)/8
       break
     }
   }
   for(const b of others){
     if(b===f)continue
     const p=b.ragdoll?.P?.Hips||b.pos
     if(Math.abs(p.y-origin.y)>1.65)continue
     const a=p.x-origin.x,h=p.z-origin.z,along=a*u+h*v
     if(along<=0||along>len+.48)continue
     const gap=Math.abs(h*u-a*v)
     if(gap<.68)room=Math.min(room,Math.max(0,along-.56)/len+.33*gap)
   }
   const w=room-.107*Math.abs(angle)
   if(w>score){score=w;dx=u;dz=v}
   if(score>.92)break
 }
 offset.x=dx*len;offset.z=dz*len
}
