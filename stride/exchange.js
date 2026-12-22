// One contact result is shared by health, injuries, effects and the motor.
// Deformation belongs to this equipped piece, never the shared item definition.
const sat=x=>Math.max(0,Math.min(1,x));
export function absorb(B,slot,mode,raw,damage,prot,pen){
 if(!slot||prot<.19||raw<=0)return null;
 const item=B.armor[slot],mail=item.def.id==='mail';
 const cut=mode==='cut',point=mode==='thrust'||mode==='poke';
 const quality=sat((prot-.2)*2.5),wear=item.fatigue||0;
 const stress=Math.min(raw,145);
 const load=sat((stress-5)/81);
 const crush=!cut&&!point;
 const threshold=(mail?32:44+43*quality)*(1-.36*wear);
 const breach=point&&stress*(.55+pen)>threshold;
 // Flexible links, covered plates and rigid harness differ in transmitted
 // force. A clean deflection has no wound, even for high-speed contact.
 const factor=breach?.83:crush?.86-.28*quality:point?.56-.31*quality:mail?.45:.38-.23*quality;
 const absorbed=breach?0:(cut?6:crush?1.3:3)*(1+quality)*(1-.58*wear);
 // Repeated deformation consumes the padding under the same piece.
 const transfer=Math.max(0,damage-absorbed)*factor*(1+.66*wear);
 const compression=breach?0:load*(1.9+wear*9)*(1+.45*sat(1-B.stamina/35));
 const hp=Math.min(breach?44:crush?38:point?23:18,transfer+compression);
 item.fatigue=sat(wear+load*(crush?.29:.21)*(1-.28*quality));
 return {hp,load,held:!breach,mail,loose:item.fatigue>.72&&load>.68};
}
export function receive(A,B,cap,dir,result,now){
 const k=result.load,d=B.duel;
 if(!d||!B.alive||B.ragdoll)return;
 const scale=(.22+.78*k)*Math.min(1,93/d.mass)*(1+.38*sat(1-B.stamina/38));
 B.useStamina(1.4+scale*8);
 B.vel.x+=dir.x*.51*scale;B.vel.z+=dir.z*.51*scale;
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
   ai.backT=.24+.21*k;ai.cd=Math.max(ai.cd,.19);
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
  a.cd=0;a.backT=0;a.rushT=.21;a.replyUntil=0;
 }else if(d<desired-.31&&!(a.rushT>0)){
  a.backT=Math.max(a.backT,.14);
 }else if(d>desired+.26&&d<desired+1.14&&tg.duel.recover>.09){
  a.cd=Math.min(.11,a.cd);a.rushT=.19;
 }
}
