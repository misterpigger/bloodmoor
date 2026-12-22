// The Web Audio listener stays at the origin facing -Z. Convert each
// mouth into camera coordinates, including pitch and spectator cameras.
const playing=new Set()
export function positionVoice(ac,out,master,send,f,camera,blocked,source,room){
 const pan=ac.createPanner(),air=ac.createBiquadFilter(),wet=ac.createGain()
 pan.panningModel='HRTF';pan.distanceModel='inverse'
 pan.refDistance=2.1;pan.rolloffFactor=.88;pan.maxDistance=60
 air.type='lowpass';air.Q.value=-.8
 out.connect(air);air.connect(pan);pan.connect(master)
 if(send){air.connect(wet);wet.connect(send)}
 const delta=camera.position.clone(),q=camera.quaternion.clone()
 let next=0,wall=false
 function follow(first=false){
  const at=f.headPos||f.pos,now=ac.currentTime,eye=camera.position
  delta.subVectors(at,eye)
  const d=delta.length()
  if(now>=next||first){
   next=now+.10;wall=false
   const samples=Math.min(48,Math.ceil(d/.33))
   for(let i=1;i<samples;i++){
    const t=i/samples
    if(blocked(eye.x+delta.x*t,eye.y+delta.y*t,eye.z+delta.z*t)){
     wall=true;break
    }
   }
  }
  delta.applyQuaternion(q.copy(camera.quaternion).invert())
  const set=(p,v)=>{if(first)p.value=v;else p.setTargetAtTime(v,now,.025)}
  if(pan.positionX){set(pan.positionX,delta.x);set(pan.positionY,delta.y);set(pan.positionZ,delta.z)}
  else pan.setPosition(delta.x,delta.y,delta.z)
  const rear=Math.max(0,delta.z/Math.max(.1,d))
  set(air.frequency,wall?1150:Math.max(2300,10800/(1+.075*d)-2500*rear))
  set(wet.gain,(room==='crypt'?1.5:room==='tavern'||room==='mill'?1.14:.68)/(1+.16*d))
  set(out.gain,wall?.43:1)
 }
 playing.add(follow);follow(true)
 source.addEventListener('ended',()=>{playing.delete(follow);air.disconnect();pan.disconnect();wet.disconnect()},{once:true})
}
export function followVoices(){for(const follow of playing)follow()}
