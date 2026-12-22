const trialParams=new URLSearchParams(location.search);
const trial=(key,a,b,c)=>trialParams.get('v_'+key)==='A'?a:trialParams.get('v_'+key)==='C'?c:b;
// Alternate takeoffs. Swing duration can exceed the interval between steps
// in a run. Stance length is limited by leg reach, independent of direction.
export function footController({V,sstep,clamp,lerp,groundY,sStep,clock}){
 const tmp=V(),travel=V();
 return function advance(m,h,sp,fat,reach){
  const f=m.f,p=f.pos,v=f.vel,F=m.front,S=m.side;
  const forward=v.dot(F),side=v.dot(S),across=Math.abs(side)/Math.max(sp,.1);
  const running=sstep(1.95,3.32,sp),stride=sstep(.08,1.22,sp);
  const floor=groundY(p.x,p.z,p.y+.05);
  // A low riser isn't a jump. Keep the previous plant until toe-off.
  const onFeet=Math.abs(p.y-floor)<(m.grounded?.235:.055)&&Math.abs(f.vy||0)<.42&&!f.pin&&(!f.rec||!!f.rec.feet)&&f.slideT<=0;
  if(!onFeet)m.force.set(0,0,0);
  const kicking=onFeet&&f.kickT>=0&&f.kickT<.435;
  const reset=!m.frames||!onFeet||!m.grounded;
  // A direction change can reverse the requested force in one tick.
  // Project the landing from the acceleration the leg can follow.
  // This state affects just the free boot, never input or collisions.
  const prediction=m.stepForce??=V();
  if(reset)prediction.copy(m.force);
  else prediction.lerp(m.force,1-Math.exp(-h*22));
  // Predict the unsupported lean separately from voluntary travel.
  // Remember it through the short delay between an impulse and takeoff.
  const bias=(m.fallLine??=V()).copy(f.bal).addScaledVector(f.balV,.105).setY(0);
  // The foot sees the remaining momentum of the same contact as the
  // shoulders. A held input alone is never a reason to take a catch step.
  if(!reset&&!kicking&&m.touch>0){
    bias.x+=.048*(m.pushX||0);bias.z+=.048*(m.pushZ||0)
  }
  if(reset||kicking||f.rec||f.climb||sp>=3.25)m.hitTime=0;
  if(m.hitTime>0){
    // Use the component missing from the balance solver only. A second
    // impulse opposite to the first must still be able to cancel it.
    const projected=bias.dot(m.hitLine);
    const need=.145+.128*sstep(2.65,7.8,m.hitLoad);
    if(projected>-.07)bias.addScaledVector(m.hitLine,Math.max(0,need-Math.max(0,projected)));
    m.hitTime=Math.max(0,m.hitTime-h);
  }
  if(!m.hitTime)m.hitLoad=0;
  const risk=bias.length(),line=m.stepLine??=V();
  m.rescue=reset?0:Math.max(0,(m.rescue||0)-h);
  m.braceTime=reset?0:Math.max(0,(m.braceTime||0)-h);
  if(!reset&&risk>.137&&sp<3.25&&!f.rec&&!f.climb){
    if(!m.rescue||bias.dot(line)<risk*.45||risk>m.peak){
      line.copy(bias).normalize();
      m.peak=risk;
    }
    m.rescue=.18;
  }
  const saving=m.rescue>0;
  m.catchLoad=lerp(m.catchLoad||0,saving?sstep(.082,.295,Math.max(risk,m.peak*.56)):0,1-Math.exp(-h*(saving?19:8)));
  m.absorb=reset?0:(m.absorb||0)*Math.exp(-h*12);
  const y=onFeet?floor:p.y;
  m.floorY=reset||Math.abs(y-m.floorY)>.32?y:lerp(m.floorY,y,1-Math.exp(-h*15));
  const catchStep=saving||Math.hypot(f.bal.x,f.bal.z)>.1||m.recover>.11;
  // Pivot into lateral travel. Keep a backwards step backwards, with
  // hysteresis at the diagonal so a small turn doesn't reverse both knees.
  if(forward<-.56*sp)m.reverse=true;
  if(forward>-.32*sp||sp<.18)m.reverse=false;
  const dir=m.reverse?-1:1;
  const steer=-Math.atan2(side*dir,Math.max(.05,forward*dir));
  // Keep the pelvis open during a sidestep. Turn into a sustained run.
  const limit=.86+.37*running;
  const target=onFeet?clamp(steer,-limit,limit)*sstep(.22,1.93,sp):0;
  // The view can turn in one input tick. Keep the pelvis continuous
  // in world space while the spine and feet follow at different rates.
  const delta=f.yaw-(m.viewYaw??f.yaw);
  m.viewYaw=f.yaw;
  const spin=reset?0:Math.atan2(Math.sin(delta),Math.cos(delta));
  m.pivot=reset?0:Math.max(sstep(1.35,5,Math.abs(spin)/h),(m.pivot||0)*Math.exp(-h*7));
  const pivoting=m.pivot;
  const previous=clamp((m.gaitYaw||0)-spin,-1.23,1.23);
  const wanted=clamp((target-previous)*15,-5.7,5.7);
  m.yawRate=reset?0:lerp(m.yawRate||0,wanted,1-Math.exp(-28*h));
  const yaw=m.gaitYaw=lerp(previous+m.yawRate*h,
    previous+clamp((target*.54-previous)*(1-Math.exp(-h*19)),-11*h,11*h),pivoting);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const G=(m.gaitFront??=V()).copy(F).multiplyScalar(c).addScaledVector(S,-s);
  const R=(m.gaitSide??=V()).copy(S).multiplyScalar(c).addScaledVector(F,s);
  // Keep a full swing at speed. The planted leg can run out of reach
  // before the cadence timer expires, so schedule a flight phase too.
  const stretch=running*sstep(.65,.97,forward/Math.max(sp,.01))*(1-pivoting);
  const lateralWalk=sstep(.54,.91,across)*sstep(.68,1.63,sp)*(1-running);
  const interval=lerp(clamp(.467-.039*sp-.029*running+.016*fat-.021*across,.282,.47),
    clamp(.46-.033*sp+.012*fat,.309,.46),stretch)-.038*lateralWalk;
  // Give walking a short double-support phase between swings.
  // Limit time without support at a jog and on lateral cuts. Only
  // a committed forward sprint needs substantial overlap of the swings.
  const flight=running*(.21+.019*stretch+.015*sstep(3.35,4.35,sp)+.104*across)-.078*(1-running);
  // Place the next boot under the moving chest on an unexpected shove.
  const catchWeight=catchStep&&onFeet?(1-running)*sstep(.04,.18,m.recover+.65*f.bal.length()):0;
  const capture=(m.capture??=V()).copy(m.ribs.v).multiplyScalar(.097)
    .addScaledVector(f.balV,.09).setY(0).clampLength(0,.21).multiplyScalar(catchWeight);
  // During a reversal, zero speed lasts a few ticks. Avoid stepping
  // into an idle stance and then immediately stepping back out of it.
  // Input against a wall can request continuous acceleration even
  // though the body is stationary. Settle instead of marching in place.
  m.blocked=reset?0:sp<.12&&m.force.lengthSq()>6?(m.blocked||0)+h:0;
  const acceptance=1-sstep(.07,.17,m.blocked);
  const settling=(1-stride)*(1-sstep(1.2,6,m.force.length())*acceptance);
  const moving=sp>.46;
  if(reset){m.last=null;m.until=0}
  m.until=Math.max(0,(m.until||0)-h*(1+.68*pivoting));
  let next=null,best=sp<.15?.127:.095,inAir=0,due=false;
  for(const a of m.feet){
    if(reset||!a.heading)(a.heading??=V()).copy(G);
    const lead=a.sign===(f.mainArm==='L'?1:-1)?1:-1;
    const guard=(f.guardHeight||0)*(1-stride),short=(f._hfW||0)*(1-stride);
    const spread=.168+.033*short-.023*guard+.04*(f.crouchAmt||0)+.044*m.bracing+.024*m.near-(.076+.016*running)*stride+.046*across*stride;
    // Commit the lead foot once per loaded movement. Keep its landing
    // through recovery so it cannot shuffle back at the end of the arc.
    const stagger=(lead*(.151+.04*reach+.046*short+.034*guard)+(lead>0?m.stepThrough+.018*m.impulse:0))*settling;
    // The checking step has a short lead-in. Only move an unweighted
    // foot through the regular takeoff and landing solver.
    const advance=m.check&&!m.check.done&&lead>0?.158*(1-running):0;
    const widen=.038*m.impulse*settling;
    a.home.copy(p).addScaledVector(R,(spread+widen)*a.sign).addScaledVector(G,stagger+advance)
      .addScaledVector(f.bal,.51).addScaledVector(f.balV,.036);
    if(a.sign*capture.dot(R)>=-.025)a.home.add(capture);
    a.home.y=p.y+(f.ankY||.09);
    if(reset||a.p.distanceToSquared(p)>2.1){
      a.p.copy(f.rec?.feet?.[a.sign===1?1:0]||a.home);a.p.y=a.home.y;a.phase=1;a.pitch=a.lift=0;a.rescue=false;
    }
    if(a.phase<1){
      // Redirect a free boot early. Late in swing, keep the imminent
      // contact and let the next foot recover instead of snapping over.
      if(saving&&!a.rescue&&a.phase<.52&&a.sign*line.dot(R)>-.24){
        a.rescue=true;a.gather=false;(a.line??=V()).copy(line);
        a.load=sstep(.105,.4,m.peak);
        a.time=Math.min(a.time,.25);
      }
      inAir++;continue
    }
    const err=tmp.subVectors(a.home,a.p).setY(0);
    const lag=err.dot(v)/Math.max(.1,sp);
    const error=err.addScaledVector(v,.38*interval).length();
    const pivot=1-a.heading.dot(G);
    const priority=(a.supported===false&&onFeet?.85:0)+error+Math.max(0,pivot-.08)*.43+(moving&&m.last!==a?.65:0);
    if(priority>best){next=a;best=priority;due=lag>.49-.09*running||error>.91-.08*running}
  }
  m.grounded=onFeet;
  if(saving&&!inAir&&!m.braceTime){
    // Step out on the falling side. For a fore/aft fall, advance the
    // boot already on that side of the centre of mass.
    const side=line.dot(R);
    const lead=Math.abs(side)>.42?(side>0?1:0):
      (tmp.subVectors(m.feet[1].p,m.feet[0].p).dot(line)>0?1:0);
    const candidate=m.feet[lead];
    const other=m.feet[1-lead];
    const stranded=tmp.subVectors(other.p,p).setY(0).length()>.41;
    if(m.savedFoot&&m.gatherTime>0){
      const rear=m.feet[m.savedFoot.sign>0?0:1];
      // Bring the trailing boot under the hips if it has been left back.
      next=tmp.subVectors(p,rear.p).dot(line)>.25||rear.p.distanceToSquared(p)>.16?rear:null;
    }else if(!m.savedFoot&&m.hitTime>0){
      // A wide planted stance can already carry this impact.
      const ahead=tmp.subVectors(candidate.p,p).dot(line);
      if(ahead<.24+.085*sstep(.145,.3,m.peak))next=candidate;
      else if(stranded)next=other;
    }else if(candidate===m.last&&stranded)next=other;
    else if(tmp.subVectors(candidate.p,p).dot(line)<.29&&candidate!==m.savedFoot&&
       (candidate!==m.last||m.catchLoad>.64||next===candidate))next=candidate;
  }
  m.gatherTime=Math.max(0,(m.gatherTime||0)-h);
  if(!saving||!m.gatherTime)m.savedFoot=null;
  // Check BOTH loaded ankles before cadence or the choice of rescue
  // side can strand one. Predict just the remaining weight transfer.
  let overdue=null,worst=0;
  if(onFeet&&!reset&&!kicking&&!f.rec&&!f.climb&&(saving||pivoting>.15||across>.33||m.heldUntil>0||m.touch>0||sp<2.53||m.force.dot(v)>3.5)){
    for(const a of m.feet){
      if(a.phase!==1||!a.supported)continue;
      const offset=tmp.subVectors(p,a.p).setY(0);
      const d=offset.length(),out=Math.max(0,offset.dot(v)/Math.max(.01,d));
      const stress=saving||pivoting>.15||across>.33||m.heldUntil>0||m.touch>0;
      const limit=(stress?.432:.505)*clamp((f.legLen[0]+f.legLen[1])/.91,.92,1.05);
      const excess=d+Math.min(.086,out*.041)-limit;
      if(excess>worst){worst=excess;overdue=a}
    }
    if(overdue){
      next=overdue;due=true;
      const free=m.feet[overdue.sign===1?0:1];
      // Bring the other foot down first. Do not invent a flight phase
      // when the fighter is being shoved or pulled.
      if(free.phase<1)free.time=Math.min(free.time,Math.max(.116,.205-1.02*worst));
    }
  }
  // The farther boot can be the only useful one to move, even if it
  // is currently ahead of the capture point. Repeating the same short
  // rescue step otherwise leaves both feet on one side of the hips.
  if(onFeet&&!kicking&&!inAir&&!reset&&sp<3.25){
    const l=m.feet[0],r=m.feet[1];
    const x=tmp.subVectors(l.p,p).setY(0).dot(R),z=tmp.subVectors(r.p,p).setY(0).dot(R);
    if(x>.065||z<-.065){
      const side=x>.065?l:r;
      next=overdue=side;due=true;m.until=0;
      if(saving&&side.sign*line.dot(R)<-.25)m.savedFoot=m.feet[side===l?1:0]
    }
  }
  // During a switchback, release the foot travelling outwards first.
  // Never steal support from an impact save or a leg at full extension.
  if(!reset&&onFeet&&!saving&&!inAir&&!overdue&&!kicking&&sp>.38&&running<.48){
    const lateral=v.dot(R),lead=m.feet[lateral>0?1:0];
    const room=tmp.subVectors(m.feet[1].p,m.feet[0].p).dot(R);
    if(Math.abs(lateral)>.42&&room<.204&&next!==lead){
      next=lead;due=true;
      if(room<.135)m.until=0
    }
  }
  // During a tight pivot the pelvis can rotate across two planted
  // boots before either ankle runs out of reach. Lift the inward leg
  // while there is still room to pivot on the other one.
  const stance=tmp.subVectors(m.feet[1].p,m.feet[0].p).dot(R);
  const closing=reset?0:clamp(((m.prevWidth??stance)-stance)/h,0,2.4);
  m.prevWidth=stance;
  if(onFeet&&!kicking&&!inAir&&!reset&&!saving&&!overdue&&!f.rec&&
      stance<.158&&stance-closing*.078<.093){
    const l=tmp.subVectors(m.feet[0].p,p).dot(R)
    const r=tmp.subVectors(m.feet[1].p,p).dot(R)
    next=m.feet[l+r>0?0:1];due=true;m.until=0
  }
  // The first two running steps start with a walking support span.
  // A fixed cadence can strand the trailing leg until it pulls the
  // entire pelvis down. Let the toe break contact on extension.
  const behind=next?tmp.subVectors(p,next.p).dot(G):0;
  // In a cutting step the trailing leg can already be at full reach
  // before the forward axis turns. Measure lag along actual travel.
  const trail=next&&sp>.6?tmp.subVectors(p,next.p).dot(v)/sp:0;
  const cut=pivoting*sstep(.98,1.97,sp)*sstep(.22,.74,across);
  const unwind=cut>.09&&trail>.46&&inAir===1&&m.last?.phase>.78&&!saving;
  const breakToe=unwind||stretch>.56&&behind>.418&&inAir===1&&m.last?.phase>.58;
  const ready=!inAir||!saving&&(breakToe||inAir===1&&flight>.01&&m.last?.phase>1/(1+flight)-.061);
  if(next&&ready&&!kicking&&(!m.braceTime||due)&&onFeet&&!reset&&(!f.rec||f.rec.t>(f.rec.settle||.105))&&(overdue||saving||breakToe||m.until<=0||!moving||(due||catchStep)&&(stretch<.6||m.force.length()>3||m.until<interval*.09))){
    next.rescue=saving;
    next.gather=!!(saving&&m.savedFoot&&m.savedFoot!==next);
    if(saving){
      (next.line??=V()).copy(line);
      next.load=sstep(.105,.4,m.peak);
    }
    m.last=next;m.until=moving?interval:0;
    m.until*=1-.115*next.sign*m.favor;
    (next.outward??=V()).copy(R).multiplyScalar(next.sign);
    // Shorten the loaded interval and toe clearance on the sore side.
    // Preserve the ankle target on rescue steps, stairs and pivots.
    const tissue=f.tissue;
    next.sore=tissue&&!saving&&pivoting<.25?(next.sign>0?tissue.right:tissue.left)||0:0;
    next.shin=next.sore?next.sore*(next.sign>0?tissue.shinR:tissue.shinL):0;
    next.takeoff=running;next.extension=stretch;
    next.lateral=across*(1-running);
    // A pivot brings the free boot across the loaded one. Reserve
    // clearance for the entire arc, even if the player changes direction.
    const pivot=Math.max(across*stride,sstep(.32,.85,Math.abs(yaw)));
    next.height=.026+.027*stride+(.0955+.01*stretch)*running+.009*across*stride+.024*pivot+.014*sstep(2.2,5.6,Math.abs(m.yawRate));
    // Set pitch from the travel direction at release.
    next.drive=stride*v.dot(G)/Math.max(sp,.1);
    // Preserve the character of the step through a direction change.
    next.height*=1-.19*next.shin;
    next.walk=(1-running)*sstep(.55,1.9,v.dot(G))*(1-across*across);
    next.clearance=next.avoid=0;next.phase=0;next.start.copy(next.p);next.push=next.pitch;
    // Budget the step from where the other ankle is already planted.
    // Keep the chosen swing clock stable all the way to touchdown.
    if(!saving&&moving&&lateralWalk>.01){
      const other=m.feet[next.sign===1?0:1];
      const behind=tmp.subVectors(p,other.p).dot(v)/sp;
      const limit=clamp((.426-behind)/sp,Math.min(.248,interval),interval);
      m.until=lerp(m.until,limit,lateralWalk);
    }
    // During a pivot the loaded foot may already be behind the hip.
    // Bring the returning foot down in time to take the load.
    if(!saving&&cut>.04){
      const other=m.feet[next.sign===1?0:1];
      const lag=tmp.subVectors(p,other.p).dot(v)/sp;
      const limit=clamp((.47-lag)*(1+.66*pivoting)/sp,.235,interval);
      m.until=lerp(m.until,Math.min(limit,m.until),sstep(.02,.53,cut));
      const stranded=sstep(.19,.42,lag)*sstep(.07,.5,cut);
      m.until*=1-.13*stranded;
    }
    next.span=1+flight;
    if(breakToe)next.span-=.12*sstep(.41,.6,behind);
    next.time=moving?lerp(interval,Math.min(m.until,interval),Math.max(lateralWalk,cut))*next.span:.205+.086*sstep(3,9,m.force.length());
    if((catchStep&&stretch<.6)||(!inAir&&due&&sp<1.6))next.time=Math.min(next.time,.254-.063*catchWeight);
    if(overdue&&!running)next.time=Math.min(next.time,.228);
    // Keep the new plant long enough to take weight. Only accelerate
    // a catch when the supporting knee can actually extend against it.
    if(saving){
      const ext=f.effort?.[next.sign===1?'L':'R']?.extension??.4
      next.time*=clamp(1.05-.115*ext,.94,1.08)
    }
    if(saving){
      next.time=Math.min(next.time,.224-.042*next.load);
      next.height=clamp(next.height+.033*next.load,.052,.109);
    }
  }
  let count=0,sway=0,drop=0;
  m.support.set(0,0,0);
  for(const a of m.feet){
    const oldX0=a.p.x,oldZ0=a.p.z,stepping=a.phase<1,rescueStep=a.rescue;
    // A kick takes over the free leg without discarding the stance.
    // Finish a step already under way on the supporting side. Move the
    // return point only while the kicking foot is clear of the floor.
    if(kicking&&a.sign===1){
      a.phase=1;a.rescue=false;
      a.p.lerp(a.home,(1-Math.exp(-h*18))*sstep(.02,.135,f.kickT));
      a.pitch*=Math.exp(-h*22);a.lift=0;
    }
    if(kicking&&a.sign===-1){
      if(a.phase<1){
        // Finish the supporting step under the pelvis before extension.
        a.time=Math.min(a.time,.118);
        a.goal.lerp(a.home,1-Math.exp(-h*29));
      }
      else {
        const d=tmp.subVectors(p,a.p).setY(0).length();
        if(d>.32)a.p.lerp(a.home,(1-Math.exp(-h*23))*sstep(.32,.54,d));
      }
    }
    if(a.phase<1){
      const t=a.phase;
      // A boot leaving at a walk must catch up as the body accelerates.
      if(moving&&v.dot(G)>2.35&&m.force.dot(v)>4)a.time=Math.min(a.time,interval*(1+flight));
      // Replan on acceleration or braking, then fix the contact location.
      if(t<.91){
        // On a lateral cut, the leading hip already puts its boot ahead
        // of the root. Compensate to keep the opposite leg within reach.
        const lead=interval*(1-flight)*(1-.24*(1-running)*sstep(1.5,8,prediction.dot(G)))*(.455-.078*stretch-(.063-.039*stretch)*stride*sstep(.6,1.9,v.dot(G)));
        // Do not add a full forward stride to an already offset
        // lateral stance. The pelvis must still reach both ankles.
        const lateral=across*sstep(.5,1.7,sp)*(1-pivoting)*(.58+.42*sstep(.025,.25,m.strokeLoad));
        const ahead=(a.time*(1-t)+lead*(1-.29*lateral)*(1-.32*(a.sore||0)))/(1+.66*pivoting);
        travel.copy(v).setY(0).addScaledVector(prediction,Math.min(.056,ahead*.32)*(1-.68*lateral)*acceptance);
        // A reversal during swing should not send the heel past the
        // stopping point. Only trim travel against the current velocity.
        if(sp>.35&&prediction.dot(v)<0){
          const trim=sstep(3,14,-prediction.dot(v))*sstep(.11,.29,ahead);
          travel.addScaledVector(v,-.126*trim*(1-pivoting));
        }
        travel.multiplyScalar(ahead);
        const leadOffset=clamp(a.sign*v.dot(R)/Math.max(.5,sp),0,1);
        travel.addScaledVector(v,-.052*leadOffset*stride*a.lateral-.043*lateral*leadOffset);
        const cross=travel.dot(R),width=.058-(a.home.x-p.x)*R.x*a.sign-(a.home.z-p.z)*R.z*a.sign;
        // Limit cross-body reach relative to the predicted pelvis at
        // contact. Using the opposite boot here strands both feet behind.
        travel.addScaledVector(R,a.sign*Math.max(0,width-a.sign*cross*lead/ahead));
        tmp.copy(a.home).add(travel);
        if(a.rescue){
          // Bound the reach relative to the moving hip. Keep the trailing
          // foot on its side even as the legs close during a quick save.
          const offset=travel.subVectors(tmp,p).setY(0);
          const outward=a.sign*offset.dot(R);
          offset.addScaledVector(R,a.sign*Math.max(0,.104-outward));
          const lead=offset.dot(a.line);
          if(a.gather){
            // After the first plant, restore stance width behind it.
            // Predict the remaining travel only while still moving.
            const along=a.line.dot(G),speed=Math.max(0,v.dot(a.line));
            const rear=.105+.052*Math.abs(along);
            const aim=speed*(a.time*(1-t)+.058)-rear;
            offset.addScaledVector(a.line,clamp(aim-lead,-.43,.17));
          }else if(a.line.dot(R)*a.sign>-.22){
            const limit=.354+.105*a.load+Math.max(0,v.dot(a.line))*(1-t)*a.time*.61;
            // Do not pull a loaded leading foot back towards the pelvis.
            const advance=(a.start.x-p.x)*a.line.x+(a.start.z-p.z)*a.line.z;
            const aim=Math.min(limit,Math.max(.255+.093*a.load,advance+.105));
            offset.addScaledVector(a.line,clamp(lead,aim,limit)-lead);
          }
          tmp.copy(p).add(offset.clampLength(0,.51+.11*(1-t)));
        }

        // Shorten the last step under braking, including the late part of
        // a running stride. Bound the adjustment as the heel arrives.
        if(t>.32){
          const stop=Math.min(ahead,sp/Math.max(1,prediction.length()));
          tmp.addScaledVector(v,-.031*sstep(2.4,3.8,sp)*sstep(.32,.68,t)*sstep(5,26,-prediction.dot(v))*sstep(.01,.14,ahead-stop*.68));
        }
        // Never choose a landing on top of a boot already carrying weight.
        const other=m.feet[a.sign>0?0:1];
        if(other.phase===1){
          const gap=travel.subVectors(tmp,other.p).setY(0);
          if(gap.lengthSq()<.0484){
            const outward=gap.dot(R)*a.sign;
            tmp.addScaledVector(R,a.sign*Math.max(0,.154-outward)*(1-sstep(.12,.22,gap.length())));
          }
        }
        // Clip the proposed contact back to this storey at ledges.
        let gy=groundY(tmp.x,tmp.z,p.y+.05);
        if(onFeet&&Math.abs(gy-floor)>.31){
          let lo=0,hi=1;
          for(let j=0;j<5;j++){
            const mid=(hi+lo)/2;
            if(Math.abs(groundY(lerp(p.x,tmp.x,mid),lerp(p.z,tmp.z,mid),p.y+.05)-floor)<.31)lo=mid;
            else hi=mid;
          }
          tmp.lerp(p,1-lo);gy=groundY(tmp.x,tmp.z,p.y+.05);
        }
        tmp.y=(onFeet?gy:p.y)+(f.ankY||.09);
        // An unloaded ankle can still redirect as the body turns through
        // the step. Keep the final centimeters fixed for heel strike.
        const turning=pivoting*(1-running)*sstep(.3,1.3,sp);
        const rate=a.rescue?38:36-12*sstep(.32,.68,t)+turning*17;
        a.goal.lerp(tmp,t===0?1:(1-Math.exp(-rate*h))*(1-sstep(.585+.15*turning,.91,t)));
        // Filtering two individually safe targets can leave their average
        // inside the supporting boot on a switchback. Reserve the contact
        // patch after filtering, while the free foot can still steer.
        if(other.phase===1){
          const gap=travel.subVectors(a.goal,other.p).setY(0);
          const lane=.148+.032*Number(!!a.rescue)+.015*across-.032*running;
          const otherSide=tmp.subVectors(other.p,p).dot(R)*a.sign;
          const missing=Math.max(.112,Math.min(lane,.27-otherSide))-a.sign*gap.dot(R);
          if(missing>0){
            const move=missing*(1-sstep(.76,.985,t))
            a.goal.addScaledVector(R,move*a.sign);
            gap.addScaledVector(R,move*a.sign)
          }
          const dist=gap.length();
          if(dist<.148){
            if(dist<.01)gap.copy(a.outward);
            else gap.multiplyScalar(1/dist);
            a.goal.addScaledVector(gap,(.148-dist)*(1-sstep(.73,.91,t)));
          }
        }
      }
      // A pivot and a balance save both shorten swing. In a clinch,
      // budget one transfer, even if the hands release halfway through.
      if(t===0)a.loadedStep=(m.heldUntil>0||m.touch>0||m.press>.16)&&onFeet;
      const duration=a.time/(1+.66*pivoting);
      const swingTime=a.loadedStep?Math.max(duration,.17-.027*sstep(2,4,sp)):duration;
      const u=a.phase=Math.min(1,t+h/swingTime),w=Math.sin(Math.PI*u);
      // Boots keep their world heading under load. Rotate through the
      // free part of the step, bounded even during a sudden reversal.
      const ang=Math.atan2(a.heading.z*G.x-a.heading.x*G.z,a.heading.dot(G));
      const speed=9+7*pivoting;
      const da=clamp(ang*(1-Math.exp(-h*(24+12*pivoting))),-h*speed,h*speed)*sstep(0,.18,u);
      const oldX=a.heading.x;
      a.heading.set(oldX*Math.cos(da)+a.heading.z*Math.sin(da),0,a.heading.z*Math.cos(da)-oldX*Math.sin(da));
      // Taper acceleration into both contacts. A cubic by itself
      // starts at zero velocity but full acceleration.
      const ease=u*u*(3-2*u)+.165*(u*u*u*(10+u*(6*u-15))-u*u*(3-2*u));
      // Fold the rear leg first. Keep the heel behind the knee until
      // mid-swing and unwind smoothly into contact. Fade out on a pivot.
      const push=sstep(.4,1.8,v.dot(G))*stride;
      const drive=a.pushWeight=lerp(t?(a.pushWeight??push):push,push,1-Math.exp(-h*24));
      // A walking foot has already begun to roll forward by toe-off.
      // Let the knee lead early, then decelerate the shin before contact.
      const walk=(a.walk||0)*(1-.83*pivoting);
      // Preserve the launch arc while braking. Steering and ground
      // clearance still follow the live landing target.
      const releaseWeight=1-sstep(.41,.93,u);
      const runArc=lerp(running,a.takeoff??running,releaseWeight);
      const extension=lerp(stretch,a.extension??stretch,releaseWeight);
      const track=ease+walk*(-.012*Math.sin(2*Math.PI*u)*w+.042*w*(1-sstep(.045,.35,u)))+runArc*drive*.062*w*(1-sstep(.15,.55,u))-(.032*runArc+drive*(.044+.025*runArc)*(1-u))*w*w;
      // Fold the knee on toe-off. Delay the forward reach of the shin
      // until the thigh has passed under the pelvis, then sweep back
      // towards the ground with a slightly flexed knee.
      const cycle=extension*drive*(1-.88*pivoting);
      a.lift=a.height*w*w*(1.35-.7*u)
        +drive*(.029+(.087+.031*extension)*runArc)*w*w*(1-sstep(.26,.64,u))
        +cycle*w*w*(.117*(1-sstep(.27,.58,u))+.1155*sstep(.37,.63,u));
      // Unload the heel sooner and round the crest of the recovery arc.
      a.lift+=cycle*w*w*(.114*(1-sstep(.12,.37,u))-.023*(1-sstep(.36,.6,u)));
      // Keep short-lived changes of steering out of the ankle path.
      // Fade to the exact plant over the final part of the swing.
      const trail=(a.trail??=V());
      if(!t)trail.copy(a.start);
      a.p.lerpVectors(a.start,a.goal,track);
      const fold=1-sstep(.28,.61,u),sweep=sstep(.54,.82,u);
      a.p.addScaledVector(G,cycle*w*w*(-.057*fold+.126*(1-fold)-.103*sweep));
      // A sprint rolls off a fixed forefoot. Keep the ankle behind for
      // the first part of swing, then sweep under the pelvis without a
      // second height peak. Preserve obstacle clearance on irregular steps.
      const freeArc=cycle*(a.loadedStep||a.rescue?0:1)*(1-sstep(.035,.18,Math.abs(a.goal.y-a.start.y)));
      const heel= Math.pow(Math.sin(Math.PI*Math.pow(u,.74)),2);
      const arc=.292*heel+.046*w*w*sstep(.37,.68,u);
      a.lift=lerp(a.lift,arc,freeArc*.89);
      a.p.addScaledVector(G,freeArc*(-.102*Math.sin(Math.PI*Math.min(1,u/.44))+.056*w*w*(1-sstep(.53,.87,u))));
      trail.lerp(a.p,1-Math.exp(-h*48));
      const cushion=.67*a.lateral+.51*(1-a.lateral);
      a.filter=lerp(t?a.filter:0,cushion,1-Math.exp(-22*h));
      a.p.lerp(trail,a.filter*(1-sstep(.31,.91,u)));
      // A small outward arc starts and ends at zero speed. Use the
      // takeoff direction so crossing the stance never flips the path.
      a.p.addScaledVector(a.outward,(.015+.021*a.lateral)*w*w);
      // Clear a riser early and delay the descent over its lip.
      const rise=a.goal.y-a.start.y;
      a.lift+=Math.min(.2,Math.abs(rise))*sstep(.04,.15,Math.abs(rise))*w*w*.52;
      // Anticipate a boot crossing the supporting ankle on a reversal.
      // Ease into a higher arc before passing. Never kick the grounded
      // boot sideways or move the landing point at the last instant.
      const support=m.feet[a.sign>0?0:1];
      if(t<.62&&support.phase===1){
        const dx=a.goal.x-a.start.x,dz=a.goal.z-a.start.z;
        const x=support.p.x-a.start.x,z=support.p.z-a.start.z;
        const at=clamp((x*dx+z*dz)/Math.max(.00001,dx*dx+dz*dz),.18,.85);
        const near=1-sstep(.075,.195,Math.hypot(x-dx*at,z-dz*at));
        const needed=near*clamp(.171-a.height,.015,.083);
        a.clearance=lerp(a.clearance,Math.max(a.clearance,needed),1-Math.exp(-h*18));
      }
      a.lift+=a.clearance*w*w;
      // The supporting boot may have arrived after we planned the arc.
      // Route the swing beside it while there is still room to steer.
      if(support.phase===1){
        const delta=tmp.subVectors(a.p,support.p).setY(0);
        const separation=Math.hypot(delta.x,delta.z,a.p.y+a.lift-support.p.y);
        const need=1-sstep(.075,.222,separation);
        a.avoid=lerp(a.avoid,need,1-Math.exp(-h*(need>a.avoid?39:19)));
      }
      const avoid=a.avoid*sstep(.025,.25,u)*(1-sstep(.71,.97,u));
      a.p.addScaledVector(a.outward,.048*avoid);
      a.lift+=.042*avoid;
      // Unload through the heel. The toe stays put until takeoff,
      // then the ankle follows a curved path under the trailing hip.
      const rear=tmp.subVectors(p,a.p).dot(G);
      if(extension>.001&&rear>.28&&!a.rescue&&!kicking){
        const excess=rear-.28;
        const fold=excess*excess/(excess+.112)*extension*sstep(0,.218,u);
        a.p.addScaledVector(G,fold*.75);
        a.lift+=fold*.46;
      }
      a.p.y+=a.lift;
      // Unroll the rear boot, clear the ground and meet it heel first.
      // Keep approach pitch through contact. The stance spring settles it.
      a.drive=lerp(a.drive??0,stride*v.dot(G)/Math.max(sp,.1),1-Math.exp(-13*h));
      const toeDown=(.44+.39*runArc+.056*cycle)*sstep(.025,.29,u)*(1-sstep(.35,.76,u));
      const heelFirst=(.112-.064*runArc)*sstep(.56,.85,u);
      const rolling=lerp(a.push,a.drive*(toeDown-heelFirst),sstep(.07,.34,u));
      const release=lerp(a.push,.63,sstep(0,.26,u))*(1-sstep(.26,.71,u));
      a.pitch=lerp(rolling,release-heelFirst,walk);
      // Support the heel on the toe arc until the entire foot is airborne.
      // Keep the lift in the foot state so both IK passes agree.
      if(walk){
        const lift=.093*sstep(0,.27,u)*(1-sstep(.26,.755,u))+.012*w*w;
        const extra=walk*Math.max(0,lift-a.lift);
        a.lift+=extra;a.p.y+=extra;
      }
      sway-=a.sign*w;drop=Math.max(drop,(.014+.013*running)*stride*lerp(1-w*w,w*w,running));
      if(u===1){
        let stamp=0;
        if(a.rescue&&onFeet){
          const n=a.line,reach=tmp.subVectors(a.p,p).dot(n);
          // Only a landing ahead of the weight can arrest the fall.
          // Preserve tangent velocity and leave an unsupported fall alone.
          if(!a.gather&&reach>.085&&(f.bal.dot(n)>.028||m.hitTime>0||v.dot(n)>.24)&&Math.abs(a.p.y-p.y-(f.ankY||.09))<.15){
            const leg=f.effort?.[a.sign===1?'R':'L'];
            const strength=leg?clamp(.85+.42*leg.brace-.19*leg.thigh.injury,.67,1.11):1;
            stamp=Math.min(1,sstep(.085,.29,reach)*(.48+.52*a.load)*m.traction*strength);
            m.absorb=stamp;m.savedFoot=a;
            m.hitTime=m.hitLoad=0;m.gatherTime=.18;m.rescue=.16;m.braceTime=.038+.026*stamp;
            m.saves=(m.saves||0)+1;
            const excess=Math.max(0,f.bal.dot(n));
            f.balV.addScaledVector(n,-stamp*(Math.min(.62,excess*5)+Math.max(0,f.balV.dot(n))*.72));
            m.ribs.v.addScaledVector(n,-Math.min(.44,Math.max(0,m.ribs.v.dot(n))*.72+excess)*stamp);
            m.peak*=.55;
          }
        }
        a.rescue=false;
        a.lift=0;m.landings++;m.landTime=clock();sStep(a.p,(.13+.047*sp+.17*stamp)*(1+.17*a.sign*m.favor),sp>2.65,f,a.heading);
      }
    }
    // Redirect a returning step around the supporting leg. Blend the
    // correction into the landing target so it survives the end of swing.
    if(pivoting>.001&&stepping){
      const offset=tmp.subVectors(a.p,p),width=a.sign*offset.dot(R);
      const widen=clamp(.092-width,0,.42)*sstep(0,.27,a.phase)*pivoting;
      const excess=Math.max(0,Math.abs(offset.dot(G))-.38);
      const tuck=-Math.sign(offset.dot(G))*excess*pivoting;
      a.p.addScaledVector(R,widen*a.sign).addScaledVector(G,tuck);
      if(a.phase>.65)a.goal.addScaledVector(R,widen*a.sign*(1-Math.exp(-28*h))).addScaledVector(G,tuck*(1-Math.exp(-28*h)));
    }
    if(stepping&&onFeet&&!reset&&!kicking){
      const other=m.feet[a.sign>0?0:1];
      if(other.phase===1){
        const room=tmp.subVectors(a.p,other.p).dot(R)*a.sign;
        const need=Math.max(.108,Math.min(.136+.018*Number(!!a.rescue)-.036*running,.295-a.sign*tmp.subVectors(other.p,p).dot(R)))-room;
        if(need>0)a.p.addScaledVector(R,a.sign*need*sstep(.0,.23,a.phase))
      }
    }
    if(stepping&&onFeet&&!reset&&!kicking&&running<.75){
      const delta=tmp.subVectors(a.p,p).setY(0),d=delta.length()
      const limit=.48+.055*running+.035*Number(!!a.rescue)
      if(d>limit)a.p.addScaledVector(delta,-(d-limit)/d*sstep(0,.35,a.phase))
    }
    // A late steering correction can move the desired plant much
    // faster than the ankle. Land at the reachable point instead.
    if(stepping&&onFeet&&!reset&&!kicking&&!rescueStep){
      const dx=a.p.x-oldX0,dz=a.p.z-oldZ0,d=Math.hypot(dx,dz);
      const arc=Math.sin(Math.PI*a.phase);
      const limit=h*(2.15+.35*sp+arc*(2.4+sp));
      if(d>limit){
        a.p.x=oldX0+dx*limit/d;a.p.z=oldZ0+dz*limit/d;
      }
    }
    if(onFeet){
      const ank=f.ankY||.09,sole=a.p.y-ank;
      // Cache static contacts. Refresh periodically for moving surfaces.
      if(a.phase<1||a.sampleX!==a.p.x||a.sampleZ!==a.p.z||a.sampleY!==floor||a.probe<=0||a.touch!==a.phase){
        const x=a.p.x,z=a.p.z,d=a.heading;
        a.sampleX=x;a.sampleZ=z;a.sampleY=floor;a.probe=.041;a.touch=a.phase;
        a.surface=groundY(x,z,p.y+.05);
        if(a.phase===1||a.phase>.67){
          const toe=groundY(x+d.x*.134,z+d.z*.134,p.y+.05);
          const heel=groundY(x-d.x*.062,z-d.z*.062,p.y+.05);
          const diff=toe-heel;
          a.slope=Math.abs(diff)<.089&&Math.abs(a.surface-heel)<.062?-Math.atan2(diff,.196):0;
          a.edge=Math.abs(diff)>.11;
        }else a.slope=0;
      }
      a.probe-=h;
      const supported=Math.abs(a.surface-floor)<.32;
      a.supported=supported&&!(kicking&&a.sign===1);
      if(supported){
        if(a.phase===1)a.p.y=a.surface+ank;
        else if(sole<a.surface)a.p.y=a.surface+ank;
      }
      a.grade=lerp(a.grade||0,supported?a.slope:0,1-Math.exp(-h*29));
    }else{a.grade=0;a.supported=false;a.probe=0}
    if(a.phase===1){
      // When dragged beyond leg reach the sole skids under load.
      // Avoid pinning the ankle a metre behind the hips until toe-off.
      if(onFeet&&!kicking&&a.supported&&!a.edge&&a===overdue&&inAir){
        const delta=tmp.subVectors(p,a.p).setY(0),d=delta.length();
        if(d>.515)a.p.addScaledVector(delta,Math.min(2.8*h,(d-.515)*(1-Math.exp(-h*62)))/d);
      }
      // When the stance reaches its angular limit let the heel swivel
      // about the ball of the foot before the knee twists inward.
      const error=Math.atan2(a.heading.z*G.x-a.heading.x*G.z,a.heading.dot(G));
      const release=error-clamp(error,-.39,.39);
      if(release&&pivoting>.01){
        const da=clamp(release*(1-Math.exp(-h*25*pivoting)),-h*12,h*12);
        const x=a.heading.x,z=a.heading.z;
        a.heading.set(x*Math.cos(da)+z*Math.sin(da),0,z*Math.cos(da)-x*Math.sin(da));
        a.p.x+=(x-a.heading.x)*.084;a.p.z+=(z-a.heading.z)*.084;
      }
      if(a.supported)count++;
      const behind=tmp.subVectors(p,a.p).dot(a.heading);
      // The sole settles by touchdown. Keep the toe fixed until push-off.
      const roll=(.47+.07*running+.115*stretch)*sstep(.10-.08*stretch,.365-.062*stretch,behind)*(kicking?1-sstep(0,.11,f.kickT):1);
      const unweight=clamp(-a.sign*m.windSide,0,1)*settling;
      // The unweighted heel can turn about the ball of the foot. The
      // support foot stays fixed. Restore orientation on the next step.
      if(unweight>.04&&a.supported&&!a.edge&&!kicking){
        const angle=Math.atan2(a.heading.z*G.x-a.heading.x*G.z,a.heading.dot(G));
        const da=clamp(angle-.32*m.windSide,-.48,.48)*(1-Math.exp(-h*18*unweight));
        const x=a.heading.x,z=a.heading.z;
        a.heading.set(x*Math.cos(da)+z*Math.sin(da),0,z*Math.cos(da)-x*Math.sin(da));
        a.p.x+=(x-a.heading.x)*.124;a.p.z+=(z-a.heading.z)*.124;
      }
      const trailing=sp>.6?tmp.subVectors(p,a.p).dot(v)/sp:0;
      const swivel=!kicking&&!a.edge&&a.supported?.65*sstep(.23,.52,trailing)*sstep(.035,.46,cut):0;
      const driveOff=a.supported&&!a.edge&&!kicking?running*sstep(1.9,3.5,v.dot(a.heading))*(1-pivoting):0;
      const press=driveOff*sstep(.032,.27,behind);
      const lift=(roll+.128*press)*stride*sstep(.16,1.27,v.dot(a.heading));
      a.pitch=lerp(a.pitch,Math.max(lift,.29*unweight,swivel),1-Math.exp(-(35+21*press)*h));
    }
  }
  if(kicking)sway=-.94*sstep(0,.105,f.kickT)*(1-sstep(.29,.435,f.kickT));
  if(onFeet&&!kicking&&!reset){
    // Solve the pair together, including the instant a step lands.
    // The free boot takes the correction. At double support release a heel first.
    const [left,right]=m.feet;
    const gap=tmp.subVectors(right.p,left.p).dot(R);
    const opening=Math.max(0,.127+.028*pivoting-.032*running-gap);
    if(opening>0){
      const wl=left.phase<1?1:0,wr=right.phase<1?1:0; if(!wl&&!wr)m.until=0;
      for(const a of m.feet){
        const share=(a===left?wl:wr)/Math.max(1,wl+wr);
        const offset=Math.min(opening*share,h*(a.phase<1?1.8:.66))*a.sign;
        a.p.addScaledVector(R,offset);
        if(a.phase<1)a.goal.addScaledVector(R,offset*sstep(.5,.96,a.phase)*(1-Math.exp(-h*32)));
      }
    }
  }
  for(const a of m.feet)if(a.phase===1&&a.supported)m.support.add(a.p);
  if(count)m.support.multiplyScalar(1/count).sub(p).setY(0);
  const span=tmp.subVectors(m.feet[1].p,m.feet[0].p).dot(G);
  m.turn=yaw+(m.twist=lerp(m.twist||0,clamp(span*.185,-.15,.15)*stride,1-Math.exp(-24*h)));
  const slip=Math.max(0,m.support.length()-.41);
  let purchase=0,grade=0,loaded=0;
  for(const a of m.feet)if(a.phase===1&&a.supported){
    purchase=Math.max(purchase,Math.abs(a.grade)*.27+(a.edge?.105:0));
    grade+=a.grade;
    if(f.tissue)loaded+=(a.sign>0?f.tissue.right:f.tissue.left)||0;
  }
  m.grade=lerp(m.grade||0,grade/Math.max(1,count),1-Math.exp(-h*9));
  const loading=count?loaded/count:0;
  m.hurtLoad=lerp(m.hurtLoad||0,loading,1-Math.exp(-h*20));
  m.traction=clamp((count===2?1:count?.9:.58)*(1-.24*fat-.26*m.strain)-slip-purchase-.23*m.hurtLoad,.36,1);
  const result=m.gait??={};
  result.count=count;result.onFeet=onFeet;result.sway=sway;result.drop=drop;result.stride=stride;result.running=running;
  return result;
 };
}
