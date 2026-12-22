const sat=x=>Math.min(1,Math.max(0,x))
// Hand travel in control space. Ignore camera movement, recoil, passive
// carry and held inputs. Smooth over stops at each end of an arc.
export function wind(f,h){
 const c=f.ctrl,s=f.sword,w=f.wind??={x:c.x,y:c.y,z:c.z,pace:0,work:0,empty:0}
 const active=(f.commit||f.thrust)&&s&&!s.free&&!s.stuck&&!f.throwHold&&!(f.throwT>=0)&&!f.rec&&!f.dummy
 const distance=Math.hypot(c.x-w.x,c.y-w.y,1.35*(c.z-w.z))
 w.x=c.x;w.y=c.y;w.z=c.z
 const travel=active?Math.min(.11,distance)/h:0
 w.pace+=(travel-w.pace)*(1-Math.exp(-h*10))
 const demand=sat((w.pace-.65)/1.65)
 w.work=Math.min(3,Math.max(0,w.work+h*(demand-(1-demand)*1.25)))
 const overload=sat((w.work-.46)/1.52)
 if(active&&w.pace>.3){
  const load=Math.min(1.38,.73+.27*s.def.weight)
  f.useStamina(Math.min(2.6,w.pace)*h*load*(2.45+7.5*overload))
  if(demand>.22)f.staminaDelay=Math.max(f.staminaDelay,.21)
 }
 // Only continued exertion while already exhausted can cause a collapse.
 const spent=active&&w.work>1.82&&demand>.48&&f.stamina<1&&f.duel?.grounded&&
   !f.climb&&!f.pin&&!f.ragdoll&&f.kickT<0&&!f.prone&&f.stagger<=0
 w.empty=spent?w.empty+h:Math.max(0,w.empty-2*h)
 if(w.empty<.85)return false
 w.empty=w.work=w.pace=0
 return true
}
