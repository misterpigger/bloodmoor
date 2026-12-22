// Short impulse responses, baked once. Time is in seconds, decay to -60 dB.
const spec={
 strainWood:[.46,[[97,.56,.14],[218,.42,.083],[468,.29,.12],[1153,.14,.054]],.32],
 scrub:[.29,[[162,.23,.06],[692,.12,.024]],.98],
 hinge:[.36,[[174,.45,.12],[384,.31,.14],[812,.22,.11],[1575,.08,.048]],.29],
 timber:[.34,[[122,.78,.28],[257,.36,.19],[493,.23,.13],[1096,.16,.07]],.65],
 oak:[.24,[[177,.77,.21],[318,.48,.19],[685,.19,.09],[1622,.23,.064]],.77],
 stone:[.145,[[226,.67,.085],[637,.31,.043],[2160,.13,.057]],.92],
 steel:[.43,[[452,.45,.095],[1234,.25,.19],[2772,.31,.37],[3883,.16,.21],[6500,.16,.19]],.88],
 plate:[.31,[[161,.83,.18],[339,.51,.14],[870,.36,.19],[1857,.17,.13],[3448,.18,.12]],.81],
 mail:[.29,[[1260,.27,.046],[2937,.48,.09],[5181,.34,.084]],.56],
 clay:[.32,[[567,.6,.16],[1267,.51,.23],[2922,.32,.18]],.66],
 glass:[.52,[[1822,.3,.11],[3071,.5,.36],[4602,.35,.27],[6270,.21,.23]],.29],
 crack:[.42,[[172,.53,.17],[357,.28,.13],[1201,.16,.07]],1],
 grit:[.21,[[210,.7,.123],[460,.15,.035]],.52],
 cloth:[.22,[[148,.48,.12]],.61],
 splash:[.38,[[456,.24,.086],[723,.27,.04]],.58],
 drag:[.275,[[1755,.14,.085],[3589,.18,.071]],.52],
 thump:[.26,[[82,.92,.21],[152,.37,.09],[303,.28,.08]],.54],
 latch:[.26,[[496,.54,.11],[963,.43,.105],[2436,.29,.12]],.66]
}
function bake(ac,kind,variant){
 let seed=kind.charCodeAt(0)*187+variant*231+1
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const [duration,modes,dry]=spec[kind],sr=24000,b=ac.createBuffer(1,Math.floor(sr*duration),sr),x=b.getChannelData(0)
 const grains={strainWood:19,scrub:42,hinge:21,mail:14,grit:31,drag:27,crack:10,splash:18,cloth:8,latch:3}[kind]||1
 for(let j=0;j<grains;j++){
  const u=j/grains,at=Math.floor(sr*duration*.71*(u+rand()*.45/grains)),pitch=kind==="strainWood"?1.17-.38*u+.065*rand():kind==="hinge"?.69+.32*Math.sin(2.6*u)+.036*rand():.89+rand()*.24
  const strength=(1-u*.78)*(j?(.25+rand()*.52):1)
  for(const [hz,g,life] of modes){
   if(j&&(kind==='grit'||kind==='scrub'))break
   const w=2*Math.PI*hz*pitch/sr,r=Math.exp(-6.91/(sr*life)),a=2*Math.cos(w)*r
   let y0=0,y1=Math.sin(w)*g*strength
   for(let i=at;i<Math.min(x.length,at+life*sr);i++){
    x[i]+=y1
    const v=a*y1-r*r*y0;y0=y1;y1=v
   }
  }
  let lp=0,base=0
  const soft=['cloth','splash','thump','timber'].includes(kind),damp=soft?.16:kind==='drag'?.57:.83
  const length=sr*(soft?.12:kind==='grit'?.013:.044)*pitch
  for(let i=0;i<length&&i+at<x.length;i++){
   lp+=damp*(rand()*2-1-lp);base+=(lp-base)*.075
   x[i+at]+=(lp-base)*dry*strength*(1-i/length)**3
  }
 }
 let peak=.001
 for(let i=0;i<x.length;i++){
  x[i]*=Math.min(1,i/12,(x.length-i)/240)
  peak=Math.max(peak,Math.abs(x[i]))
 }
 for(let i=0;i<x.length;i++)x[i]*=.88/peak
 return b
}
export function materials(ac,master,send,camera,blocked){
 const buffers={},limits=new Map(),right=camera.position.clone(),delta=right.clone()
 let active=0,serial=0
 const pending=Object.keys(spec)
 function prepare(){
  const k=pending.shift()
  if(!buffers[k])buffers[k]=[bake(ac,k,0),bake(ac,k,1)]
  if(pending.length)setTimeout(prepare,25)
 }
 setTimeout(prepare,20)
 function route(node,p,reflect=true){
  delta.subVectors(p,camera.position)
  const d=delta.length(),pan=ac.createStereoPanner()
  right.set(1,0,0).applyQuaternion(camera.quaternion)
  pan.pan.value=Math.max(-.93,Math.min(.93,delta.dot(right)/Math.max(.5,d)))
  let wall=false
  if(d>2&&d<28){
   const eye=camera.position,n=Math.min(18,Math.ceil(d/.48))
   for(let i=1;i<n;i++){
    const t=i/n
    if(blocked(eye.x+delta.x*t,eye.y+delta.y*t,eye.z+delta.z*t)){wall=true;break}
   }
  }
  if(wall||d>5){
   const filter=ac.createBiquadFilter()
   filter.frequency.value=wall?1320:Math.max(2500,16000/(1+.08*d))
   filter.Q.value=-2
   node.connect(filter);node=filter
   if(wall){const g=ac.createGain();g.gain.value=.45;node.connect(g);node=g}
  }
  node.connect(pan);pan.connect(master)
  if(reflect&&send)pan.connect(send)
 }
 function play(k,p,level,rate=1,delay=0){
  if(!p||!spec[k]||active>=20||ac.state!=='running')return
  const now=ac.currentTime,d=camera.position.distanceTo(p)
  const strength=level/(1+(d*.18)**1.4)
  if(!(strength>.006)||d>36||now<(limits.get(k)||0))return
  limits.set(k,now+(k==='drag'?.09:.031))
  const src=ac.createBufferSource(),g=ac.createGain()
  const bank=buffers[k]??=[bake(ac,k,0),bake(ac,k,1)]
  src.buffer=bank[++serial%2]
  src.playbackRate.value=Math.max(.56,Math.min(1.7,rate*(.951+(serial*37%100)*.001)))
  g.gain.value=strength;src.connect(g);route(g,p)
  active++;src.onended=()=>{active--}
  src.start(now+delay+d/343)
 }
 return {route,play,get count(){return active}}
}
