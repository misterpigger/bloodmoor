// One contact result is shared by health, injuries, effects and the motor.
// Deformation belongs to this equipped piece, never the shared item definition.
const sat=x=>Math.max(0,Math.min(1,x));
export function absorb(B,slot,mode,raw,damage,prot,pen,surface=null){
 if(!slot||prot<.19||raw<=0)return null;
 const item=B.armor[slot],mail=item.def.id==='mail';
 const cut=mode==='cut',point=mode==='thrust'||mode==='poke';
 // Hits on one limb should not weaken the opposite sleeve or greave.
 const region=surface?.region;
 const spots=region?(item.localWear??=Object.create(null)):null;
 const quality=sat((prot-.2)*2.5),wear=spots?.[region]??(spots?0:item.fatigue||0);
 const stress=Math.min(raw,145),inc=surface?.inc??1;
 const load=sat((stress-4)/78)*(.52+.48*inc);
 // A capsule can extend beyond the rendered piece. Treat a miss as a
 // padded seam, without metal effects or damage to the adjacent plate.
 if(surface?.liner)return {hp:Math.min(33,stress*(.44+.18*inc)),load,held:true,liner:true};
 const threshold=(mail?38:63+51*quality)*(1-.26*wear);
 const breach=point&&stress*(.36+pen)*(.35+.65*inc)>threshold;
 // One reduction only. 'damage' already includes the base armor modifier.
 // An intact surface can transmit impact without opening a wound.
 // The generic piercing modifier already in damage must not also
 // subtract most of the force of a blunt contact.
 const blunt=mode==='blunt'||mode==='haft'||mode==='flat';
 const fraction=point?(mail?.5:.36-.16*quality):mail?.44:.31-.14*quality/* (Build 333) through armour a good blow is felt: 4 damage a hit through harness, 9 through mail, was hitting a post */;
 const crush=(mail?.78:.76-.18*quality)+.065*load;
 const force=breach?damage*.9:blunt?stress*crush:stress*fraction;
 const transfer=force*(.52+.48*inc)*(1+.58*wear+.17*load*inc);
 const hp=Math.min(raw,breach?58:blunt?58:mail?44:point?30:27,transfer+load*wear*5);
 const next=sat(wear+load*(cut?.145:.21)*(1-.28*quality));
 if(spots)spots[region]=next;
 item.fatigue=Math.max(item.fatigue||0,next);
 return {hp,blunt,load,held:!breach,mail,loose:next>.72&&load>.68};
}
export function receive(A,B,cap,dir,result,now,P){
 const k=result.load,d=B.duel;
 if(!d||!B.alive||B.ragdoll)return;
 const support=d.grounded?(d.gait?.count===2?1:.53)*d.traction:0;
 const scale=(1.27-.32*support)*(.11+.97*k)*Math.min(1,93/d.mass)*(1+.38*sat(1-B.stamina/38));
 if(P){
  const torque=(P.z-B.chest.z)*dir.x-(P.x-B.chest.x)*dir.z;
  d.spin=Math.max(-5,Math.min(5,d.spin+torque*k*9));
 }
 B.useStamina(.55+scale*(result.blunt?18:result.held&&!result.liner?12:9));
 if(result.held&&!result.liner)d.compress=Math.min(1,(d.compress||0)+scale*.82);
 B.vel.x+=dir.x*.69*scale;B.vel.z+=dir.z*.69*scale;
 B.shove(dir,.84*scale);
 B.bodyHit(cap.zone==='head'?'Head':cap.zone.startsWith('leg')?'Hips':'Spine2',dir,3.8*scale);
 if(scale>.54)B.stagger=Math.max(B.stagger,.09+.13*k);
 if(A?.duel)A.duel.hit('Spine2',{x:-dir.x,y:-dir.y,z:-dir.z},scale*1.65);
 // The defender can keep an action already in progress on light contact.
 // A heavy impact instead buys the attacker room to move.
 if(!B.isPlayer&&B.ai&&!B.dummy){
  const ai=B.ai;
  ai.strafe=dir.dot(d.side)>0?1:-1;ai.strafeT=.82;
  if(scale>.54||B.stamina<22){
   ai.backT=.19+.18*k;ai.cd=Math.max(ai.cd,.19);
   ai.phase='guard';ai.pt=0;ai.rushT=0;
  }else if(ai.phase==='guard'&&B.stamina>34){
   ai.replyAt=now+ai.react;ai.replyUntil=ai.replyAt+.42;
  }
 }
}
// Step around pressure. Preserve deliberate pauses and the existing attack
// windup, stamina, guard, targeting and navigation rules.
export function footworkAI(f,tg,d,desired,now){
 const a=f.ai;
 if(d>desired+1.05){a.backT=0;a.rushT=0}
 if(a.phase!=='guard'||f.stagger>0||a.block>0||f.stamina<24)return;
 if(now>=a.replyAt&&now<a.replyUntil&&d<desired+.84){
  a.cd=0;a.backT=0;a.rushT=.21;a.replyUntil=0;a.answerUntil=now+.34;
 }else if(d<desired-.31&&!(a.rushT>0)){
  a.backT=Math.max(a.backT,.14);
 }else if(d>desired+.26&&d<desired+1.14&&tg.duel.recover>.09){
  a.cd=Math.min(.11,a.cd);a.rushT=.19;
 }
}

// React to the approach visible at decision time. Don't keep tracking
// the target through a reversal during the reaction delay.
export function reactAI(f,t,d,reach,speed,point,style,threat){
 const a=f.ai;
 if(a.block>0||a.threatCd>0||!t.sword||f.stagger>.06||f.stamina<17||
    a.phase==='strike'||a.phase==='windup'&&a.pt>.14||d>reach+1.52)return;
 const m=f.duel,dx=t.pos.x-f.pos.x,dz=t.pos.z-f.pos.z;
 if(dx*m.front.x+dz*m.front.z<.24*d)return;
 // (Build 332) A man sees the wind-up, not just the blade once it is flying: by then his guard came up after the blow had landed, and
 // forty seconds of fighting had three parries in it. Read it once a wind-up, better with skill, and bring the guard to that side in time.
 const w=t.ai;
 if(w&&!t.isPlayer&&!t.remote&&w.phase==='windup'&&w.atk&&!w.atk.thrust&&w.pt>.13&&a.readOf!==w.atk&&a.phase==='guard'&&f.sword&&f.sword.def.kind!=='fist'){
  a.readOf=w.atk;
  if(Math.random()<.16+a.skill*.62+(style==='wary'?.14:style==='hot'?-.16:0)){
   a.threatCd=.7;a.seenMotion=null;
   a.watchX=-w.atk.s[0]*.86;a.watchY=w.atk.s[1]*.9;
   a.blockDelay=Math.max(.07,a.react*.7);
   a.block=a.blockDelay+Math.max(.16,(w.setTime||.35)-w.pt)+.3;
   return;
  }
 }else if(!w||w.phase!=='windup')a.readOf=null;
 const move=speed>2.7&&threat(f);
 if(!move&&!point&&!(t.commit&&speed>4.5))return;
 const cautious=style==='wary',bold=style==='hot';
 a.threatCd=bold?.73:cautious?.53:.64;
 if(Math.random()>.17+a.skill*.76+(cautious?.15:bold?-.12:0)){
  if(!bold&&a.phase==='guard')a.backT=.105;
  return;
 }
 const p=move?move.p:t.sword.H;
 a.seenMotion=move?{p:move.p.clone(),v:move.v.clone(),ax:move.ax.clone(),w:move.w}:null;
 a.watchX=(p.x-f.chest.x)*m.side.x+(p.z-f.chest.z)*m.side.z;
 a.watchY=p.y-f.chest.y;
 a.blockDelay=Math.max(.085,Math.min(.265,a.react*(cautious?.8:bold?1.13:1)));
 a.block=a.blockDelay+(bold?.26:cautious?.42:.35);
 if(a.phase==='windup'){a.pt=0;a.phase='guard'}
}
export function deflect(f,now){
 if(!f?.duel||f.isPlayer||f.remote||!f.ai||f.guardW()<=.5||f.stamina<28)return;
 const a=f.ai;
 a.replyAt=now+a.react+(a.temper==='wary'?.12:0);
 a.replyUntil=a.replyAt+.32;
 a.block=Math.min(a.block,.11);
}
export function separate(f,t,wish,desired,now){
 const dx=t.pos.x-f.pos.x,dz=t.pos.z-f.pos.z,d=Math.hypot(dx,dz);
 if(d<.001||d>desired+1.15||f.grabMode||f.wrestler||f.offG?.grab)return;
 const x=dx/d,z=dz/d,a=f.ai;
 const closing=(f.vel.x-t.vel.x)*x+(f.vel.z-t.vel.z)*z;
 // A short commitment survives the normal spacing reflex. A hurt or
 // retreating opponent can still break contact without a magnetic tether.
 const bold=a.temper==='hot',cautious=a.temper==='wary';
 const ready=f.stamina>28&&f.stagger<=.04&&!f.rec&&!t.rec&&f.duel.grounded;
 // Let the same footwork carry through the entire action, including
 // a lateral exit instead of an automatic retreat after every exchange.
 if(ready&&a.phase==='windup'&&a.arcSide&&!(a.block>0)){
   const turn=a.arcSide*a.arcWeight*.72;
   const step=a.driveWeight*.88;
   wish.x=wish.x*.43+x*step-z*turn;wish.z=wish.z*.43+z*step+x*turn;
 }else if(ready&&a.phase==='recover'&&a.arcSide&&!(a.backT>0)){
   const step=a.continueUntil>now?.78:-.12;
   wish.x=x*step-z*a.arcSide*.59;wish.z=z*step+x*a.arcSide*.59;
 }
 const armed=f.sword&&f.sword.def.kind!=='fist'&&desired>1;
 const opportunity=t.duel.recover>.065||t.stagger>.07||a.phase==='strike'||d<1.04;
 if(!ready||d>desired+.62)a.insideUntil=0;
 else if(now>=(a.nextInside||0)&&d<desired+.31&&
    (opportunity||bold)&&(!cautious||t.stagger>.07||d<1.04)){
   a.insideUntil=now+(armed?(bold?.54:.38):(bold?1.09:.87));
   a.nextInside=a.insideUntil+(bold?1.85:cautious?4:2.8);
 }
 if(now<a.insideUntil&&a.phase!=='recover'&&!(a.block>0)){
   const push=armed?-.28+1.23*sat((d-.85)/.48):.28+.72*sat((d-.63)/.44);
   const arc=(a.strafe||1)*(.13+.32*sat((.98-d)/.31));
   wish.x=x*push-z*arc;wish.z=z*push+x*arc;
   a.backT=0;
   return;
 }
 // Yield less to an opponent who is already stepping through.
 const space=Math.max(armed?Math.min(1.31,desired-.025):.85,desired-(a.temper==='hot'?.35:a.temper==='wary'?.14:.24));
 const pressure=sat((space-(t.ai?.insideUntil>now?.58:0)+.15+Math.min(.53,Math.max(0,closing)*.136)-d)/.45);
 if(pressure<=0)return;
 const stop=Math.max(0,wish.x*x+wish.z*z-(1-1.6*pressure));
 const side=a.strafe*pressure*(a.temper==='hot'?.28:.59);
 wish.x-=x*stop+z*side;wish.z+=x*side-z*stop;
}

// Sample motion once at commitment. A change of direction during the
// animation can wrong-foot the opponent until their next decision.
export function prepare(f,t,d,desired,now){
 const a=f.ai,m=f.duel;
 const tired=sat((48-f.stamina)/36);
 const response=now<(a.answerUntil||0);
 const retreat=t.vel.dot(m.front),across=t.vel.dot(m.side);
 const balance=sat((m.traction-.38)*1.8);
 const travel=Math.hypot(f.ctrl.x-a.atk.s[0],f.ctrl.y-a.atk.s[1]);
 a.setTime=(.32+.14*sat(travel)+.11*tired+.08*(1-balance)-
   (response?.095:0))/Math.max(.78,Math.min(1.3,a.aggr));
 a.answerUntil=0;
 if(response)a.feint=false;
 a.arcSide=Math.abs(across)>.65?Math.sign(across):(a.strafe||1);
 a.arcWeight=sat((desired+.28-d)*.76-retreat*.22);
 a.driveWeight=sat((d-desired+.44)*.85+retreat*.2)*balance;
 a.continueUntil=0;
}
export function recoverChoice(f,t,d,desired,now){
 const a=f.ai,m=f.duel;
 const open=t.stagger>.06||t.duel.recover>.09||t.vel.dot(m.front)>.86;
 const spent=f.stamina<36||m.strain>.32||m.traction<.55;
 const crowded=d<desired-.23;
 const press=open&&!spent&&!crowded&&d<desired+.76;
 a.continueUntil=press?now+.45:0;
 a.resetTime=spent?.52:press?.235:crowded?.34:.39;
 a.pause=spent?.85:press?.08:crowded?.32:.48;
 a.arcSide=a.arcSide||a.strafe||1;
 if(spent||crowded){
   a.insideUntil=0;
   a.backT=spent?.43:.19;
 }else if(press)a.backT=0;
}
