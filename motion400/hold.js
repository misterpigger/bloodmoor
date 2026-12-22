import {Vector3,Quaternion} from 'three'
const point=new Vector3(),palm=new Vector3(),shoulder=new Vector3(),target=new Vector3()
const rotation=new Quaternion(),inverse=new Quaternion(),identity=new Quaternion()
// Snapshot both opponents before correcting either pose. A reciprocal
// grip must never chase its own result within the same render pass.
export function readHolds(f){
 if(!f.duel)return
 for(const arm of [f.fists.L,f.fists.R,f.offG]){
   const g=arm?.grab
   if(g?.k==='f'&&g.bone)(g.visual??=new Vector3()).copy(g.loc).applyMatrix4(g.bone.matrixWorld)
 }
}
export function fitHolds(f,dt,update){
 if(!f.duel||!f.alive||f.ragdoll||f.rec||f.pin)return
 let changed=false
 for(const side of ['Left','Right']){
   const arm=f.sword?(side[0]===f.mainArm?null:f.offG):f.fists[side[0]]
   const g=arm?.grab
   if(g?.k!=='f'||!g.visual||g.B.ragdoll||!g.B.alive||f.limbs['arm'+side[0]].sev)continue
   const upper=f.bones[side+'Arm'],hand=f.bones[side+'Hand']
   hand.getWorldQuaternion(rotation)
   shoulder.setFromMatrixPosition(upper.matrixWorld)
   palm.set(side==='Right'?-.082:.082,-.03,0).applyQuaternion(rotation)
   palm.add(point.setFromMatrixPosition(hand.matrixWorld)).sub(shoulder)
   target.subVectors(g.visual,shoulder)
   // A crossed or blocked arm may never reach the contact, even when
   // the target is inside its nominal reach. Let the grip slip free.
   const miss=palm.distanceTo(target)
   g.missed=Math.max(0,(g.missed||0)+dt*(miss>.24?1:-2))
   if(g.missed>.05||miss>.38)g.lostContact=true
   if(palm.lengthSq()<.026||target.lengthSq()<.026||palm.distanceToSquared(target)<.000225)continue
   upper.parent.getWorldQuaternion(inverse).invert()
   rotation.setFromUnitVectors(palm.normalize().applyQuaternion(inverse),target.normalize().applyQuaternion(inverse))
   const angle=identity.angleTo(rotation)
   rotation.slerp(identity,1-Math.min(.76,dt*7/Math.max(.001,angle)))
   upper.quaternion.premultiply(rotation).normalize()
   update(upper);changed=true
 }
 if(changed)f.updateCaps()
}
