// Reduced muscle/tendon units. The joint solver owns bone length and contact.
// Activation follows effort, the series spring follows actual joint excursion.
const sat=x=>Math.max(0,Math.min(1,x));
const unit=()=>({drive:0,fatigue:0,length:0,v:0,injury:0,limit:1,load:0});
function pair(){return {upper:unit(),grip:unit(),thigh:unit(),calf:unit()}}
function system(f){
  return f.effort??={L:pair(),R:pair(),shape:new Float32Array(16),support:1,power:1,yield:0,shock:0,trunk:unit(),wind:0,breath:0,vent:0,grip:1,guard:0,drive:1,core:0}
}
export function loadInjury(f,c,amount,kind){
  if(!f.alive||f.undead==='skel'||amount<=0)return;
  const m=system(f),side=m[c.zone.endsWith('L')?'L':'R'];
  const target=c.zone.startsWith('arm')?(c.ba.endsWith('ForeArm')?side.grip:side.upper):
    c.zone.startsWith('leg')?(c.ba.endsWith('UpLeg')?side.thigh:side.calf):
    c.zone==='torso'?m.trunk:null;
  if(!target)return;
  // A brief strain can dissipate while loss of limb function persists.
  target.injury=sat(target.injury+amount*(1-target.injury)*.83);
  target.fatigue=sat(target.fatigue+amount*(kind==='bruise'?.54:.28));
  if(target===m.trunk)m.wind=sat(m.wind+amount*(kind==='bruise'?.85:.55));
}
function advance(q,goal,excursion,h,hurt){
  q.drive+=(sat(goal)-q.drive)*Math.min(1,h*(goal>q.drive?19:9));
  q.v+=h*((q.drive+.35*excursion-q.length)*490-q.v*36);
  q.length=Math.max(0,Math.min(1.4,q.length+h*q.v));
  const strain=sat(q.length*.7+Math.abs(q.v)*.033);
  q.fatigue=sat(q.fatigue+h*(strain*strain*.14*(1+q.injury)-.17*(1-q.drive)));
  q.injury=Math.max(0,q.injury-h*.044*(1-.82*hurt));
  q.load=strain;
  q.limit+=((1-.44*q.injury*(.35+.65*strain)-.21*q.fatigue)-q.limit)*Math.min(1,13*h);
}
function bend(a,b,c){
  if(!a||!b||!c)return 0;
  const p=a.matrixWorld.elements,q=b.matrixWorld.elements,r=c.matrixWorld.elements;
  const ax=q[12]-p[12],ay=q[13]-p[13],az=q[14]-p[14],bx=r[12]-q[12],by=r[13]-q[13],bz=r[14]-q[14];
  return sat(1-(ax*bx+ay*by+az*bz)/Math.sqrt(Math.max(1e-8,(ax*ax+ay*ay+az*az)*(bx*bx+by*by+bz*bz))));
}
function side(f,m,k,n,i,h){
  const a=m[k],d=f.duel,b=f.bones,up=!f.ragdoll&&f.alive;
  const foot=d.feet[i],planted=up&&foot.supported&&foot.phase===1;
  const hand=up&&f.mainArm===k?1:up?f.offW||0:0;
  const force=hand*(.29+.45*(d.strokeLoad||0)+.31*(d.contactLoad||0)+.25*(f.commit?1:0));
  const flex=bend(b[n+'Arm'],b[n+'ForeArm'],b[n+'Hand']);
  const knee=bend(b[n+'UpLeg'],b[n+'Leg'],b[n+'Foot']);
  contract(f,m,d,k,i,knee,flex,hand,planted,h);
  const wt=planted?(d.gait?.count===1?.77:.36):0;
  const ah=f.limbF('arm'+k),lh=f.limbF('leg'+k);
  advance(a.upper,force+.24*flex*hand,flex,h,ah);
  advance(a.grip,force+(f.block?.24*hand:0),Math.abs(d.follow||0),h,ah);
  advance(a.thigh,wt+(planted?.34*knee:0),knee,h,lh);
  advance(a.calf,wt*(.51+.51*(d.gait?.running||0))+(planted?.28*Math.abs(foot.pitch):0),Math.max(0,foot.pitch||0),h,lh);
}
export function effortStep(f,h){
  if(!f.duel||!f.alive||f.undead==='skel')return;
  const m=system(f),d=f.duel;
  side(f,m,'L','Left',0,h);side(f,m,'R','Right',1,h);
  const main=f.mainArm==='L'?m.L:m.R,off=main===m.L?m.R:m.L;
  const assist=(f.offW||0)*.32;
  m.grip=main.grip.limit*(1-assist)+off.grip.limit*assist;
  m.guard=1-main.upper.limit;
  const push=d.feet[0].phase===1?m.L:m.R;
  m.drive=d.gait?.count===2?(m.L.calf.limit+m.R.calf.limit)*.5:d.gait?.count?push.calf.limit:1;
  feedback(f,m,d,h);
  const activity=f.ragdoll?0:sat(.38*(d.gait?.running||0)+.42*(d.strokeLoad||0)+.32*(d.bracing||0));
  advance(m.trunk,activity,Math.abs(d.torsion||0),h,m.wind);
  m.wind=Math.max(0,m.wind-h*.125*(1-.62*activity));
  m.vent+=(sat(activity+(1-f.stamina/100)*.6+m.wind*.8+(f.lung||0)*.32)-m.vent)*h*2.6;
  m.core=sat(1-m.trunk.limit+.33*m.wind);
  m.breath=(m.breath+h*(1.5+2.3*m.vent))%(2*Math.PI);
}

// Antagonistic muscle groups. Lengths are relative to resting fiber length.
// The bone excursion sets the total path. A compliant series element lets
// active fibers shorten under a static load and stretch under impact.
function fibers(){
  return Array.from({length:8},()=>({a:0,rest:1,l:1,rate:0,force:0,fatigue:0,ready:false}))
}
function pull(u,excite,path,injury,h){
  if(!u.ready){u.rest=u.l=path;u.ready=true}
  const dt=Math.min(.032,h)
  u.a+=(sat(excite)-u.a)*(-Math.expm1(-dt*(excite>u.a?31:12)))
  const capacity=(1-.48*sat(injury))*(1-.37*u.fatigue)
  const lengthFactor=Math.exp(-((u.l-1)**2)/.148)
  const fv=u.rate<0?1/(1-.29*u.rate):1+.32*sat(u.rate*.55)
  const active=capacity*lengthFactor*fv*u.a
  const passive=Math.min(.27,5*Math.max(0,u.l-1.11)**2)
  // Semi-implicit relaxation toward equilibrium with the tendon.
  const goal=path-.064*(active+passive)
  const prev=u.l
  u.l+=(goal-u.l)*(-Math.expm1(-dt*44))
  u.rate+=((u.l-prev)/Math.max(.0001,dt)-u.rate)*(-Math.expm1(-dt*26))
  u.rest=path
  const elastic=Math.max(0,(path-u.l)*15.625)
  u.force+=(Math.min(1.34,.66*(active+passive)+.34*elastic)-u.force)*(-Math.expm1(-dt*38))
  u.fatigue=sat(u.fatigue+dt*(.11*u.force*u.force-.065*(1-u.a)))
  return u.force
}
function contract(f,m,d,k,i,knee,flex,hand,planted,h){
  const a=m[k],u=a.fibers??=fibers(),foot=d.feet[i],sign=i?1:-1
  const bendK=Math.sqrt(knee*.5),bendA=Math.sqrt(flex*.5)
  const single=d.gait?.count===1,walking=d.gait?.stride||0
  const phase=foot.phase,air=phase<1?Math.sin(phase*Math.PI):0
  const pitch=foot.pitch||0
  const side=sign*(f.bal.dot(d.gaitSide||d.side)+.063*f.balV.dot(d.gaitSide||d.side))
  const catchLoad=sat((d.catchLoad||0)+Math.max(0,side)*3+(d.absorb||0))
  const load=planted?(single?.75:.39)+.32*catchLoad:0
  const brace=sat((d.contactLoad||0)+.76*(d.bracing||0)+m.shock)
  const strike=hand*sat(.95*(d.strokeLoad||0)+.44*Number(!!f.commit)+.44*brace)
  const press=hand*Number(!!f.thrust||f.ctrl.z>.5)
  const hurtLeg=Math.max(a.thigh.injury,f.limbF('leg'+k)),hurtArm=Math.max(a.upper.injury,f.limbF('arm'+k))
  const q=pull(u[0],.06+load*(.75+.56*bendK)+.49*air*phase, .94+.27*bendK,hurtLeg,h)
  const ham=pull(u[1],.07+.28*load+.75*air*(1-phase)+.25*catchLoad,1.08-.23*bendK,hurtLeg,h)
  const calf=pull(u[2],.06+load*(.54+.94*Math.max(0,pitch)+.24*walking),1.035-.26*pitch-.07*bendK,Math.max(a.calf.injury,hurtLeg),h)
  const hip=pull(u[3],.09+load*(.61+catchLoad)+.18*air,1+.11*sign*(d.lean?.dot(d.side)||0)-.06*bendK,hurtLeg,h)
  const biceps=pull(u[4],.08+.27*hand+.34*strike+.28*brace+.32*bendA-.13*press,1.12-.33*bendA,hurtArm,h)
  const triceps=pull(u[5],.07+.13*hand+.58*strike+.39*press+.18*brace,.9+.28*bendA,hurtArm,h)
  const shoulder=pull(u[6],.11+.18*hand+.65*strike+.14*walking+.18*brace,1-.085*sign*(d.torsion||0),hurtArm,h)
  const grip=pull(u[7],.07+.29*hand+.5*strike+.31*brace,1+.045*Math.abs(d.follow||0),a.grip.injury,h)
  for(let j=0;j<8;j++){
    const x=u[j]
    m.shape[8*i+j]=sat((1-x.l)*2.65+.74*x.a*(1-.38*x.fatigue))
  }
  a.extension=q+.32*calf-.19*ham
  a.brace=sat(.39*q+.28*hip+.24*calf+.16*ham)
  a.armForce=.42*shoulder+.32*triceps+.16*grip+.10*biceps
  a.bearing=planted
}
function feedback(f,m,d,h){
  const L=m.L,R=m.R,n=Number(L.bearing)+Number(R.bearing)
  const wt=(x)=>((L.bearing?L[x]:0)+(R.bearing?R[x]:0))/Math.max(n,1)
  const main=f.mainArm==='L'?L:R
  const gain=-Math.expm1(-h*17)
  const support=n?Math.min(1.16,.83+.48*wt('brace')+.044*(n-1)):.84
  m.support+=(support-m.support)*gain
  m.power+=(.87+.28*main.armForce+.055*(m.support-1)-m.power)*gain
  m.drive*=n?Math.min(1.09,.91+.2*wt('extension')):1
  m.yield+=((n?sat(.68-wt('brace'))*m.shock:0)-m.yield)*gain
  m.shock*=Math.exp(-h*8)
}
