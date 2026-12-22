import * as T from '../vendor/three/build/three.module.js'
import {make} from './model.js'
const $=q=>document.querySelector(q),canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
scene.add(new T.HemisphereLight(0xfff3e8,0xe2c6b0,1.08))
for(const [x,y,z,c,i] of [[4,6,3,0xffe6c6,2.1],[-3,1,2,0xd4e7ff,.66],[-2,2,-4,0xffe9cf,2.4]]){
 let l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l)
}
const defs=await (await fetch('rig.json')).json(),bones=defs.map(()=>{let o=new T.Bone();o.matrixWorldAutoUpdate=false;return o}),skin=new T.Skeleton(bones,bones.map(()=>new T.Matrix4()))
const [latest,guide,run,fight,revised]=await Promise.all([make(skin),fetch('legacy.json').then(r=>r.json()),...['run','fight','step3'].map(k=>fetch(k+'.bin').then(r=>r.arrayBuffer()).then(a=>new Float32Array(a)))])
const old=guide.map(([name,v,f,i],k)=>{
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v.flat(),3));g.setIndex(f.flat());g.computeVertexNormals()
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(i.flatMap(x=>[x,0,0,0]),4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(i.flatMap(()=>[1,0,0,0]),4))
 let o=new T.SkinnedMesh(g,new T.MeshStandardMaterial({color:[0xebd2a7,0xa64032,0xd9be90][k],side:T.DoubleSide}));o.frustumCulled=false;o.bind(skin,new T.Matrix4());o.name=name;return o
})
scene.add(...old,...latest)
const extra=['footing','sword','mace','spear']
const initial=extra.indexOf(location.hash.slice(1))
const active=new Float32Array(16),force=latest[1].userData.contractions
let current=null,serial=0
async function select(i){
 const id=++serial
 if(i<3){if(layer===2)$('#layers').children[1].click();current=null;mode=i;t=i===0?.045:0;play=!!i;zoom=1;dy=0;dirty=true;return}
 play=false
 const path=extra[i-3]
 $('#info').textContent='Loading '+path+'…'
 const clips=await Promise.all([path==='footing'?'walk428':path,path==='footing'?'walkforce':path+'force'].map(async x=>new Float32Array(await (await fetch(x+'.bin')).arrayBuffer())))
 if(id!==serial)return
 current=clips;mode=i;play=true;zoom=1;dy=0;t=mode===3?.24:0;dirty=true
 if(layer===0&&mode>=4)$('#layers').children[2].click()
}
let layer=initial>=0?2:location.hash==='#muscles'?1:0,mode=0,view=0,yaw=0,zoom=1,dy=0,t=mode===3?.255:.045,play=mode===3,dirty=true
function buttons(id,names,get,set){
 const bar=$('#'+id);names.forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;bar.append(b);b.classList.toggle('active',i===get());b.onclick=async()=>{await set(i);[...bar.children].forEach((a,j)=>a.classList.toggle('active',j===get()));dirty=true}})
}
buttons('layers',['Skeleton','Muscles','Effort'],()=>layer,i=>{layer=i;if(i===2&&!current)$('#modes').children[4].click()})
buttons('modes',['Guard','Run','Duel','Footing','Sword','Mace','Spear'],()=>mode,select)
buttons('views',['Compare','Solo'],()=>view,i=>{view=i;$('aside').hidden=!!i;$('aside').style.display=i?'none':'flex'})
$('#reset').onclick=()=>{yaw=0;zoom=1;dy=0;dirty=true}
$('#pause').onclick=()=>{if(!mode)$('#modes').children[2].click();else play=!play;dirty=true}
$('input').oninput=e=>{t=e.target.value/1000;play=false;dirty=true}
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){yaw-=e.movementX*.01;dy+=e.movementY*2/(zoom*canvas.clientHeight);dirty=true}}
canvas.onwheel=e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.0015),.7,4);dirty=true}
onresize=()=>dirty=true
const root=new T.Vector3(),v=new T.Vector3(),q=new T.Quaternion(),scale=v.clone(),m=new T.Matrix4(),v2=v.clone(),q2=q.clone(),sc2=v.clone()
const meters=['Thigh','Hamstrings','Calf','Hip','Biceps','Triceps','Shoulder','Forearm'].map(name=>{
 const el=document.createElement('div')
 el.innerHTML='<b>'+name+'<em></em></b><i></i>'
 $('#loads').append(el)
 return [el.querySelector('em'),el.querySelector('i')]
})
let last=0,lastMode=-1
function draw(now){
 requestAnimationFrame(draw)
 const dt=Math.min(.09,(now-last)/1000);last=now
 if(!dirty&&!play)return;dirty=false
 let anim=current?current[0]:mode===1?run:fight,len=anim.length/(16*bones.length)
 if(play)t=(t+dt*(current?14:15)/(len-1))%1
 $('input').value=t*1000;$('#pause').textContent=play?'Pause':'Play'
 const frame=t*(len-1),idx=Math.floor(frame)
 $('#loads').hidden=!current
 if(current){
  for(let i=0;i<16;i++)active[i]=T.MathUtils.lerp(current[1][idx*16+i],current[1][Math.min(len-1,idx+1)*16+i],frame-idx)
  meters.forEach(([text,bar],j)=>{
   text.textContent='L '+Math.round(100*active[j])+' · R '+Math.round(100*active[j+8])
   bar.style.transform='scaleX('+Math.max(active[j],active[j+8])+')'
  })
 }
 function pose(anim){
 bones.forEach((b,j)=>{
  let A=b.matrixWorld;A.fromArray(anim,(idx*bones.length+j)*16).decompose(v,q,scale);m.fromArray(anim,(Math.min(idx+1,len-1)*bones.length+j)*16).decompose(v2,q2,sc2)
  A.compose(v.lerp(v2,frame-idx),q.slerp(q2,frame-idx),scale)
 })
 root.set(...defs[0][2]).applyMatrix4(bones[0].matrixWorld);root.y=1.05+dy
 skin.frame=-1
 }
 if(lastMode!==mode){
  lastMode=mode
  const labels=document.querySelectorAll('aside span')
  labels[0].textContent=mode===3?'427 · FOOTING':mode>3?'PASSIVE':'426 · GUIDE'
  labels[1].textContent=mode===3?'428 · FOOTING':mode>3?'ACTIVE':'427 · ATLAS'
  $('#duel').href='../play.html?duel&study=player&take=C&forge&muscles&demo=fight&weapon='+(['mace','spear'][mode-5]||'arming')
  $('#info').textContent=mode>3?'Same fighter and pose on both sides. The right view adds muscle contraction. Effort highlights active regions in gold. Values show relative contraction from 0 to 100. Replay at 70% speed.':mode===3?'Eight sideways pushes and two turns with matching inputs. The updated fighter is on the right. Gold shows contraction. Replay at 70% speed.':'Both models follow the same recorded poses from 426. The anatomy shows structure and deformation, with no change to injury scoring.'
 }
 let w=canvas.clientWidth,h=canvas.clientHeight,n=view?1:2,r=Math.min(devicePixelRatio,1.6)
 if(canvas.width!==Math.floor(w*r)||canvas.height!==Math.floor(h*r))renderer.setSize(Math.floor(w*r),Math.floor(h*r),false);renderer.setScissorTest(true)
 let width=canvas.width/n,height=canvas.height,aspect=width/height
 camera.top=Math.max(1.17,.77/aspect)/zoom;camera.bottom=-camera.top;camera.right=camera.top*aspect;camera.left=-camera.right;camera.updateProjectionMatrix()
 function aim(){camera.position.set(5*Math.sin(yaw),.15,5*Math.cos(yaw)).add(root);camera.lookAt(root)}
 for(let i=0;i<n;i++){
  pose(mode===3&&i!==n-1?revised:anim);aim()
  if(current&&i===n-1)force.set(active);else force.fill(0)
  latest[1].userData.tint.value=layer===2?1:0
  for(const a of [old,latest])for(const o of a)o.visible=(a===latest)===(mode>=3||i===n-1)&&(layer||o.name==='skeleton')
  renderer.setViewport(i*width,0,width,height);renderer.setScissor(i*width,0,width,height);renderer.render(scene,camera)
 }
}
$('#info').textContent='Both models follow the same recorded poses from 426. The anatomy shows structure and deformation, with no change to injury scoring.'
requestAnimationFrame(draw)

if(initial>=0)$('#modes').children[initial+3].click()
