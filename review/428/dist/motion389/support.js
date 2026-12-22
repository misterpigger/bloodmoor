// Keep pressure from an actual collision separate from proximity.
// Project the load onto the line of support. Only torso and leg targets
// respond here; velocities and positional separation belong to the solver.
const sat=x=>Math.max(0,Math.min(1,x))
export function receive(m,x,z,h){
 if(!m.grounded)return
 const mag=Math.hypot(x,z)
 if(mag<1e-6)return
 const load=Math.min(.85,mag)*(.75+.25*(1-m.traction))
 m.pushX=(m.pushX||0)+x*load/mag
 m.pushZ=(m.pushZ||0)+z*load/mag
 m.touch=.085
}
export function support(m,h,active){
 const f=m.f
 const t=m.contactShift??=m.side.clone().set(0,0,0)
 const goal=m.postGoal??=t.clone()
 const v=m.postV??=t.clone()
 const decay=Math.exp(-10*h)
 m.touch=Math.max(0,(m.touch||0)-h)
 goal.set(m.pushX||0,0,m.pushZ||0).clampLength(0,1.35)
 m.pushX=active?goal.x*decay:0;m.pushZ=active?goal.z*decay:0
 const force=active?goal.length():0
 if(force>1e-5){
  goal.multiplyScalar(1/force)
  let depth=0
  for(const a of m.feet)if(a.phase===1&&a.supported)
   depth=Math.max(depth,(a.p.x-f.pos.x)*goal.x+(a.p.z-f.pos.z)*goal.z)
  const hold=sat(depth/.24)*m.traction*sat(f.stamina/40)
  const give=sat(force*1.35)
  m.compress=Math.max(m.compress,give*(.31+.35*(1-hold)))
  goal.multiplyScalar(give*(.074-.042*hold))
  if(hold<.4&&give>.55)m.recover=Math.max(.15,m.recover)
 }else goal.set(0,0,0)
 v.addScaledVector(goal.sub(t),420*h).multiplyScalar(Math.exp(-30*h)).clampLength(0,.72)
 t.addScaledVector(v,h).clampLength(0,.079)
}
// Delayed elbow swing and a separate vertical response to landing.
// Never alter aim during attacks, a grip change or a fall.
export function carry(m,h,drive){
 const goal=drive*(.63*m.shoulderStep+.37*m.swingLag)
 m.elbowV=((m.elbowV||0)+h*440*(goal-(m.elbow||0)))*Math.exp(-h*26)
 m.elbow=Math.max(-1,Math.min(1,(m.elbow||0)+m.elbowV*h))
 const lag=Math.min(.045,Math.max(-.045,-m.hip.v.y*.055))
 m.floatV=((m.floatV||0)+h*343*(lag*drive-(m.liftHand||0)))*Math.exp(-h*26)
 m.liftHand=(m.liftHand||0)+m.floatV*h
}
