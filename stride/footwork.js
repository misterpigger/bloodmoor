// Alternate takeoffs. Swing duration can exceed the interval between steps
// in a run. Stance length is limited by leg reach, independent of direction.
export function footController({V,sstep,clamp,lerp,groundY,sStep,clock}){
 const tmp=V(),travel=V();
 return function advance(m,h,sp,fat,reach){
  const f=m.f,p=f.pos,v=f.vel,F=m.front,S=m.side;
  const forward=v.dot(F),side=v.dot(S),across=Math.abs(side)/Math.max(sp,.1);
  const running=sstep(1.95,3.32,sp),stride=sstep(.08,1.22,sp);
  const onFeet=Math.abs(p.y-groundY(p.x,p.z,p.y+.2))<.055&&Math.abs(f.vy||0)<.42&&!f.pin&&(!f.rec||!!f.rec.feet)&&f.kickT<0&&f.slideT<=0;
  if(!onFeet)m.force.set(0,0,0);
  const reset=!m.frames||!onFeet||!m.grounded;
  const catchStep=Math.hypot(f.bal.x,f.bal.z)>.1||m.recover>.11;
  // Pivot into lateral travel. Keep a backwards step backwards, with
  // hysteresis at the diagonal so a small turn doesn't reverse both knees.
  if(forward<-.56*sp)m.reverse=true;
  if(forward>-.32*sp||sp<.18)m.reverse=false;
  const dir=m.reverse?-1:1;
  const steer=-Math.atan2(side*dir,Math.max(.05,forward*dir));
  const target=onFeet?clamp(steer,-1.23,1.23)*sstep(.22,1.93,sp):0;
  const previous=m.gaitYaw||0;
  const yaw=m.gaitYaw=previous+clamp((target-previous)*(1-Math.exp(-13*h)),-8*h,8*h);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const G=(m.gaitFront??=V()).copy(F).multiplyScalar(c).addScaledVector(S,-s);
  const R=(m.gaitSide??=V()).copy(S).multiplyScalar(c).addScaledVector(F,s);
  const interval=clamp(.467-.039*sp-.029*running+.016*fat-.021*across,.282,.47);
  const flight=running*.36;
  const moving=sp>.46;
  if(reset){m.last=null;m.until=0}
  m.until=Math.max(0,(m.until||0)-h);
  let next=null,best=.095,inAir=0,due=false;
  for(const a of m.feet){
    const lead=a.sign===(f.mainArm==='L'?1:-1)?1:-1;
    const spread=.159+.04*(f.crouchAmt||0)-.071*stride+.047*across*stride;
    const stagger=lead*(.151+.04*reach)*(1-stride);
    a.home.copy(p).addScaledVector(R,spread*a.sign).addScaledVector(G,stagger)
      .addScaledVector(f.bal,.51).addScaledVector(f.balV,.036);
    a.home.y=p.y+(f.ankY||.09);
    if(reset||a.p.distanceToSquared(p)>2.1){
      a.p.copy(f.rec?.feet?.[a.sign===1?1:0]||a.home);a.p.y=a.home.y;a.phase=1;a.pitch=a.lift=0;
    }
    if(a.phase<1){inAir++;continue}
    const err=tmp.subVectors(a.home,a.p).setY(0);
    const lag=err.dot(v)/Math.max(.1,sp);
    const error=err.addScaledVector(v,.38*interval).length();
    const priority=error+(moving&&m.last!==a?.65:0);
    if(priority>best){next=a;best=priority;due=lag>.49||error>.91}
  }
  m.grounded=onFeet;
  const ready=!inAir||inAir===1&&flight>.01&&m.last?.phase>.57;
  if(next&&ready&&onFeet&&!reset&&(!f.rec||f.rec.t>.105)&&(m.until<=0||due||!moving||catchStep)){
    m.last=next;m.until=moving?interval:0;
    next.phase=0;next.start.copy(next.p);next.push=next.pitch;
    next.time=moving?interval*(1+flight):.239;
    if(catchStep||(!inAir&&due&&sp<1.6))next.time=Math.min(next.time,.254);
  }
  let count=0,sway=0,drop=0;
  m.support.set(0,0,0);
  for(const a of m.feet){
    if(a.phase<1){
      const t=a.phase;
      // Replan on acceleration or braking, then fix the contact location.
      if(t<.91){
        const ahead=a.time*(1-t)+interval*(1-flight)*.48;
        travel.copy(v).setY(0).addScaledVector(m.force,Math.min(.075,ahead*.43));
        travel.multiplyScalar(ahead);
        const cross=travel.dot(R),width=.058-(a.home.x-p.x)*R.x*a.sign-(a.home.z-p.z)*R.z*a.sign;
        // Limit cross-body reach relative to the predicted pelvis at
        // contact. Using the opposite boot here strands both feet behind.
        travel.addScaledVector(R,a.sign*Math.max(0,width-a.sign*cross*interval*(1-flight)*.48/ahead));
        tmp.copy(a.home).add(travel);
        tmp.y=groundY(tmp.x,tmp.z,p.y+.33)+(f.ankY||.09);
        a.goal.lerp(tmp,t===0?1:(1-Math.exp(-38*h))*(1-sstep(.59,.91,t)));
      }
      const u=a.phase=Math.min(1,t+h/a.time),w=Math.sin(Math.PI*u);
      const ease=u*u*(3-2*u);
      a.lift=(.047+.044*stride+.132*running)*w*(1.39-.78*u);
      a.p.lerpVectors(a.start,a.goal,ease);a.p.y+=a.lift;
      a.pitch=a.push*(1-sstep(0,.52,u))+stride*v.dot(G)/Math.max(sp,.1)*
         ((.23+.46*running)*w*(1-sstep(.27,.72,u))-.115*Math.sin(Math.PI*sstep(.54,1,u)));
      sway-=a.sign*w;drop=Math.max(drop,(.022+.032*running)*stride*lerp(1-w*w,w*w,running));
      if(u===1){
        a.lift=0;m.landings++;m.landTime=clock();sStep(a.p,.13+.047*sp,sp>2.65,f);
      }
    }
    if(a.phase===1){
      count++;m.support.add(a.p);
      const behind=tmp.subVectors(p,a.p).dot(G);
      a.pitch=(.33+.18*running)*sstep(.08,.38,behind)*stride*sstep(.16,1.27,v.dot(G));
    }
  }
  if(count)m.support.multiplyScalar(1/count).sub(p).setY(0);
  const span=tmp.subVectors(m.feet[1].p,m.feet[0].p).dot(G);
  m.turn=yaw+(m.twist=lerp(m.twist||0,clamp(span*.16,-.14,.14)*stride,1-Math.exp(-16*h)));
  const slip=Math.max(0,m.support.length()-.41);
  m.traction=clamp((count===2?1:count?.9:.58)*(1-.24*fat-.26*m.strain)-slip,.36,1);
  const result=m.gait??={};
  result.count=count;result.onFeet=onFeet;result.sway=sway;result.drop=drop;result.stride=stride;result.running=running;
  return result;
 };
}
