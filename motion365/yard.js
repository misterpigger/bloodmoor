import * as THREE from 'three';
// A static probe built from the same photographic sky as the background.
// Project rays from breast height onto the four faces of the inner court.
// Filter once into the standard roughness mip chain, no extra render per frame.
export function courtProbe(sky,pm){
 const {data,width:w,height:h}=sky.image,buf=data.slice();
 const channels=buf.length/(w*h),half=buf instanceof Uint16Array;
 const encode=half?THREE.DataUtils.toHalfFloat:x=>x;
 for(let x=0;x<w;x++){
   const lon=((x+.5)/w-.5)*Math.PI*2,dx=Math.cos(lon),dz=Math.sin(lon);
   const dist=17.2/Math.max(Math.abs(dx),Math.abs(dz));
   const along=Math.min(Math.abs(dx),Math.abs(dz))*dist;
   const sunlit=(Math.abs(dx)>Math.abs(dz)?dx:dz)<0;
   const bay=Math.abs(along%6-3);
   for(let y=0;y<h;y++){
     const v=(y+.5)/h,level=1.3+dist*Math.tan(((sky.flipY?1-v:v)-.5)*Math.PI);
     if(level>7.72)continue;
     let r,g,b;
     if(level<0){
       const sun=level<-1.7?.38:.19;
       r=sun;g=sun*.76;b=sun*.56;
     }else if(level>4.8){
       const post=along%2<.19||level<5.94||level>7.18;
       r=post?.065:.38;g=post?.047:.42;b=post?.034:.53;
     }else if(bay<.91&&level>.95&&level<3.96-bay*bay){
       const glow=bay<.07||Math.abs(level-2.52)<.06?.085:2.4;
       r=glow;g=glow*.52;b=glow*.19;
     }else{
       r=(sunlit?.51:.16)*(bay>2.42?.64:1)*(level<.68?.53:1);
       g=r*(sunlit?.87:.97);b=r*(sunlit?.71:1.04);
     }
     const i=(y*w+x)*channels;
     buf[i]=encode(r);buf[i+1]=encode(g);buf[i+2]=encode(b);
   }
 }
 const tex=new THREE.DataTexture(buf,w,h,sky.format,sky.type);
 tex.mapping=sky.mapping;tex.flipY=sky.flipY;tex.colorSpace=sky.colorSpace;tex.needsUpdate=true;
 const target=pm.fromEquirectangular(tex);tex.dispose();return target.texture;
}
export function courtyard(sun,dir,hemi,scene,probe){
 dir.set(.81,.573,.43).normalize();sun.color.setHex(0xffe6c6);sun.intensity=5.85;
 hemi.color.setHex(0xbcd8ff);hemi.groundColor.setHex(0xc59c77);hemi.intensity=.71;
 scene.fog.color.setHex(0xc7d2df);scene.fog.density=.0029;
 if(probe)scene.environment=probe;
}
