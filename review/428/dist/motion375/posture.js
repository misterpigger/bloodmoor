import {Vector3,Quaternion} from 'three'
const axis=new Vector3(),line=new Vector3(),pelvis=new Vector3()
const rotation=new Quaternion(),local=new Quaternion()

// Evaluate the combined pose in the direction of travel of the chest.
// A low guard, an impact, or an intentional thrust can still bend
// farther. Give a free swing a soft limit across all animation layers.
export function settleSwing(f,refresh,residual=false){
 const m=f.duel
 if(!m||!m.grounded||!f.sword||!f.mainArm||f.sword.def.kind==='fist'||
   f.pin||f.rec||f.climb||f.ragdoll||f.throwHold||f.throwT>=0||
   f.throwF>0||f.slideT>0||f.kickT>=0||f.sword.stuck||f.grabMode)return
 const B=f.bones
 const load=Math.max(m.winding||0,m.strokeLoad||0,Math.abs(m.torsion)*1.45)
 const available=1-Math.min(1,(f.duck||0)*2+(f.crouchAmt||0)*2+
   (f._imp||0)+m.catchLoad+m.strain+.85*m.bracing+Math.max(0,f.stagger)*3)
 if(load<.015||available<=0)return
 // The physical body can add a second bend after hand placement.
 // Only catch the excess on this pass. Keep actual impacts, falls
 // and deliberate low positions under the control of the solver.
 if(residual&&(load<.18||f.thrust||f.stagger>0||m.recover>.04))return
 B.Neck.getWorldPosition(line)
 B.Hips.getWorldPosition(pelvis)
 line.sub(pelvis)
 const pitch=Math.atan2(line.dot(m.front),line.y)
 const soft=(residual?.313:.192)+.07*(m.gait.running||0)+.08*Math.min(1,Math.max(0,-f.pitch))+
   .12*Math.min(1,Math.max(0,(f.ctrl.z-.48)*6))
 const excess=pitch-soft
 if(excess<.001)return
 const radius=residual?.017:.068
 const angle=Math.min(residual?.092:.21,excess-radius*Math.tanh(excess/radius))*Math.min(1,(residual?3:1.35)*load)*available
 if(angle<.0002)return
 // Express the world pitch correction in pelvis space. Never pull
 // the hips out of the planted footprint or change the view direction.
 B.Spine.parent.getWorldQuaternion(local).invert()
 axis.set(-m.front.z,0,m.front.x).normalize().applyQuaternion(local)
 rotation.setFromAxisAngle(axis,angle*1.07)
 B.Spine.quaternion.premultiply(rotation).normalize()
 refresh(B.Spine)
 if(residual)f.updateCaps()
}
