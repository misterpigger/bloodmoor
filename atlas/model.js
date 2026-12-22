import * as T from '../vendor/three/build/three.module.js'
export async function make(skin){
 const get=async f=>{let r=await fetch(new URL(f,import.meta.url));if(!r.ok)throw Error(f);return f.endsWith('json')?r.json():r.arrayBuffer()}
 const [map,data,shade,fibers]=await Promise.all(['map.json','body.bin','ao.bin','fiber.bin'].map(get))
 let cursor=0,count=0
 const sets={b:[],m:[],t:[]},occ=new Uint8Array(shade)
 function read(C,n){let v=new C(data,cursor,n);cursor+=v.byteLength;return v}
 for(const [name,type,n,l] of map){
  const pos=read(Int16Array,n*3),idx=read(Uint8Array,n*4),w=read(Uint8Array,n*4),faces=read(Uint16Array,l*3)
  sets[type].push({pos,idx,w,faces,n,name,start:count});count+=n
 }
 return Object.entries(sets).map(([type,list])=>{
  const N=list.reduce((a,b)=>a+b.n,0),P=new Float32Array(3*N),I=new Uint8Array(4*N),W=new Float32Array(4*N),C=new Float32Array(3*N),F=[]
  let i=0
  for(const {pos,idx,w,faces,n,name,start} of list){
   const col=new T.Color(type==='b'?(/cartilage|disc/.test(name)?0xa6947a:0xebd2a7):type==='m'?[0xa33b2c,0xa64032,0xad4030,0x913022][name.length%4]:0xd9be90)
   for(let j=0;j<n;j++){
    const a=occ[start+j]/255
    col.toArray(C,3*(i+j))
    for(let k=0;k<3;k++){P[3*(i+j)+k]=pos[3*j+k]/15000;C[3*(i+j)+k]*=a}
    const q=4*j,sum=w[q]+w[q+1]+w[q+2]+w[q+3]
    for(let h=0;h<4;h++)W[4*i+q+h]=w[q+h]/sum
   }
   I.set(idx,4*i);for(const x of faces)F.push(i+x);i+=n
  }
  const g=new T.BufferGeometry()
  for(let [key,arr,k] of [['position',P,3],['color',C,3],['skinIndex',I,4],['skinWeight',W,4]])g.setAttribute(key,new T.BufferAttribute(arr,k))
  g.setIndex(F);g.computeVertexNormals()
  const o=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.67,side:T.DoubleSide}))
  if(type==='m'){
   if(fibers.byteLength!==4*N)throw Error('Mismatched fiber map')
   const values=o.userData.contractions=new Float32Array(16)
   const tint=o.userData.tint={value:0}
   g.setAttribute('fiber',new T.BufferAttribute(new Int8Array(fibers),4))
   o.material.onBeforeCompile=shader=>{
    shader.uniforms.force428={value:values}
    shader.uniforms.tint428=tint
    shader.vertexShader='attribute vec4 fiber; uniform float force428[16]; uniform float tint428;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     if(fiber.w>.5){
       float stress=force428[int(fiber.w)-1];
       transformed+=fiber.xyz*(stress/14000.);
       vColor.rgb=mix(vColor.rgb,vec3(1.,.51,.086),tint428*stress*stress);
     }
    `)
   }
  }
  o.name=type==='b'?'skeleton':type==='m'?'muscles':'tendons';o.frustumCulled=false;o.bind(skin,new T.Matrix4());o.userData.anatomy425=true;return o
 })
}
