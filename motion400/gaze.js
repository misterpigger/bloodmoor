import {Quaternion,Euler,Vector3} from 'three'
const parent=new Quaternion(),rest=new Quaternion(),goal=new Quaternion(),delta=new Quaternion()
const headRest=new Quaternion()
const e=new Euler(0,0,0,'YXZ'),up=new Vector3()
const limit=(x,r)=>r*Math.tanh(x/r)

// One world-space sightline, shared between neck and skull after body IK.
// The head follows intended turns, not frame-to-frame neck solver error.
export function settleLook(f,dt,update,firstPerson){
 const m=f.duel,{Head:head,Neck:neck}=f.bones
 if(!neck?.userData.bq||!head?.userData.bq||head.parent!==neck||!f.alive||
    f.ragdoll||f.pin||f.climb||f.hang||f.limbs.head.sev||firstPerson){
   m.sight=null;return
 }
 const h=Math.min(.06,Math.max(0,dt))
 neck.parent.getWorldQuaternion(parent)
 rest.fromArray(neck.userData.bq)
 headRest.fromArray(head.userData.bq)
 const s=m.sight??={world:head.getWorldQuaternion(new Quaternion()),neck:neck.quaternion.clone()}
 // Follow part of the torso tilt and the actual displacement of the
 // linked head mass. A hard contact can interrupt the gaze briefly.
 e.setFromQuaternion(parent)
 up.subVectors(m.head.x,m.ribs.x).normalize()
 const yaw=f.yaw-(f._lk?.y||0)*(f.isPlayer?.60:.75)
 // Let the eyes lead while the shoulders unwind. A small fraction
 // of rib rotation keeps the face connected through a running turn.
 const turn=Math.atan2(Math.sin(e.y-yaw),Math.cos(e.y-yaw))
 const side=up.x*Math.cos(yaw)-up.z*Math.sin(yaw)
 const fore=up.z*Math.cos(yaw)+up.x*Math.sin(yaw)
 const hit=Math.min(1,(m.gazeLoad||0)*3)
 const pitch=.055-.65*(f._lk?.p||0)+limit(e.x*.28,.21)+limit((fore-.09)*(.28+.55*hit),.24)
 const roll=limit(e.z*.24-side*(.25+.47*hit),.25)
 goal.setFromEuler(e.set(pitch,yaw+limit(turn*.13,.09),roll,'YXZ'))
 // Keep a finite turning range relative to the shoulders, including
 // when the fighter folds forward or recovers from a knockdown.
 delta.copy(parent).multiply(rest).multiply(headRest)
 const angle=delta.angleTo(goal)
 if(angle>1.03)goal.slerp(delta,1-(1.03+limit(angle-1.03,.22))/angle)
 const error=s.world.angleTo(goal)
 if(error>1e-6)s.world.slerp(goal,Math.min(1-Math.exp(-h*(16+5*hit)),h*(5.6+hit)/error))
 // Allocate the turn across both joints. The skull takes the residual
 // while the neck catches up, so their two corrections never compound.
 delta.copy(parent).invert().multiply(s.world)
 goal.copy(delta).multiply(headRest.invert())
 goal.slerp(rest,.46)
 s.neck.slerp(goal,1-Math.exp(-h*23))
 neck.quaternion.copy(s.neck)
 head.quaternion.copy(s.neck).invert().multiply(delta).normalize()
 update(neck)
 f.updateCaps()
}
