import {Vector3,Quaternion} from 'three'
const ankle=new Vector3(),hip=new Vector3(),previous=new Vector3(),turn=new Quaternion(),local=new Quaternion()
// Thigh and knee can each turn within budget yet combine into a teleport.
// Redirect the thigh around its socket without scaling either leg bone.
function followFoot(f,side,index,dt,update){
 const B=f.bones,m=f.duel,upper=B[side+'UpLeg'],foot=B[side+'Foot']
 const history=m.lastFeet??=[]
 if(!upper||!foot||f.limbs['leg'+side[0]].sev){history[index]=null;return false}
 ankle.setFromMatrixPosition(foot.matrixWorld).sub(f.pos)
 const old=history[index]
 if(!old){history[index]=ankle.clone();return false}
 const step=old.distanceTo(ankle)
 const speed=index&&f.kickT>=0?6+5.8*Math.min(1,f.kickT/.105):m.grounded?12.6:6.7
 if(step<=speed*dt||step>1.3){old.copy(ankle);return false}
 hip.setFromMatrixPosition(upper.matrixWorld).sub(f.pos)
 previous.copy(old).lerp(ankle,speed*dt/step).sub(hip)
 ankle.sub(hip)
 if(previous.lengthSq()<.04||ankle.lengthSq()<.04){old.copy(ankle).add(hip);return false}
 upper.parent.getWorldQuaternion(local).invert()
 previous.normalize().applyQuaternion(local)
 ankle.normalize().applyQuaternion(local)
 turn.setFromUnitVectors(ankle,previous)
 upper.quaternion.premultiply(turn).normalize()
 m.solved[index].copy(upper.quaternion)
 update(upper)
 old.setFromMatrixPosition(foot.matrixWorld).sub(f.pos)
 return true
}
// Final local rotations after both IK passes. A change of solver (flight,
// ground, rise or clinch) must not spend the rotation budget twice.
const chain=['LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot']
export function finishStep(f,dt,update){
 const m=f.duel,B=f.bones
 if(!m||!f.alive||f.ragdoll||f.climb||f.hang||f.fallT!=null)return
 const prev=m.solved??=[]
 const transfer=!!f.rec||!!f.pin||!m.grounded||m.blend<.97
 const handoff=transfer!==m.transferring
 m.transferring=transfer
 const gait=m.gait?.running||0
 // On flat ground the planted ankle and knee already have one solve.
 // Only intervene during a handoff or a genuinely disconnected step.
 const settled=!transfer&&!handoff&&f.kickT<0
 let dirty=0
 for(let i=0;i<chain.length;i++){
   const bone=B[chain[i]]
   if(!bone||bone.userData.severed){prev[i]=null;continue}
   const q=bone.quaternion.normalize(),p=prev[i]
   if(!p){prev[i]=q.clone();continue}
   if(settled&&i<6){
     // Preserve free stride. Catch only a discontinuity at full extension.
     if(p.angleTo(q)>dt*25){
       q.copy(p.rotateTowards(q,dt*25))
       dirty|=1<<(i%2)
     }else p.copy(q)
     continue
   }
   const kick=i%2&&f.kickT>=0
   const rate=kick?26:handoff?7:transfer?10:i<2?14+6*gait:i<4?18+6*gait:16+4*gait
   if(p.angleTo(q)>dt*rate){
     q.copy(p.rotateTowards(q,dt*rate))
     dirty|=1<<(i%2)
   }else p.copy(q)
 }
 if(dirty&1)update(B.LeftUpLeg)
 if(dirty&2)update(B.RightUpLeg)
 const left=followFoot(f,'Left',0,dt,update)
 const right=followFoot(f,'Right',1,dt,update)
 if(dirty||left||right)f.updateCaps()
}

// Limit the chest before solving the arms, so both hands follow the
// same shoulder frame when a grip breaks or a stagger ends.
export function settleChest(f,dt,update){
 const m=f.duel,b=f.bones.Spine2
 if(!b||f.ragdoll||!f.alive||f.climb||f.hang||f.rec){m.chestPose=null;return}
 const q=b.quaternion.normalize(),p=m.chestPose
 if(!p){m.chestPose=q.clone();return}
 const speed=f.commit||f.thrust?14:10
 if(p.angleTo(q)>speed*dt){
   q.copy(p.rotateTowards(q,speed*dt))
   update(b)
   f.updateCaps()
 }else p.copy(q)
}
