const yieldFactor=({A:.69,B:1,C:1.28})[new URLSearchParams(location.search).get('v_impact')]||1;
import {transmitLoad} from './tissue.js';
import {respond} from './contact.js';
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
 const fraction=point?(mail?.345:.31-.145*quality):mail?.183:.19-.135*quality;
 const crush=(mail?.80:.78-.16*quality)+.052*load;
 const force=breach?damage*.9:blunt?stress*crush:stress*fraction;
 const transfer=force*(.52+.48*inc)*(1+.58*wear+.17*load*inc);
 const hp=Math.min(raw,breach?44:blunt?51:mail?29:point?23:18,transfer+load*wear*5);
 const next=sat(wear+load*(cut?.068:point?.146:.19)*(1-.28*quality));
 if(spots)spots[region]=next;
 item.fatigue=Math.max(item.fatigue||0,next);
 return {hp,blunt,load,held:!breach,mail,loose:next>.72&&load>.68};
}
export function receive(A,B,cap,dir,result,now,P,h=1/240){
 const k=result.load*(result.blunt?1:result.liner?.78:result.mail?.76:.68),d=B.duel;
 if(!B.alive||B.ragdoll)return;
 if(result.held)transmitLoad(B,cap,k);
 // Keep transmitted momentum independent of damage and armor wear.
 const zone=cap.zone,leg=zone.startsWith('leg'),node=zone==='head'?'Head':leg?'Hips':'Spine2';
 const t=sat((k-.12)/.51);
 const drive=t*t*(3-2*t)*(result.blunt?1:.48)*(zone.startsWith('arm')?.72:1);
 if(!d){
   const push=.45*k+drive;
   B.vel.x+=dir.x*push;B.vel.z+=dir.z*push;
   B.shove(dir,push);B.bodyHit(node,dir,3*k+3*drive);
   if(drive>.25)B.stagger=Math.max(B.stagger,.09+.16*drive);
   return;
 }
 const support=d.grounded?(d.gait?.count===2?1:.53)*d.traction:0;
 const scale=(1.27-.32*support)*(.11+.97*k)*Math.min(1,93/d.mass)*(1+.38*sat(1-B.stamina/38));
 B.useStamina(.55+scale*(result.blunt?18:result.held&&!result.liner?12:9));
 if(result.held&&!result.liner)d.compress=Math.min(1,(d.compress||0)+scale*.82);
 const effort=drive*Math.min(1.16,1.12-.25*support);
 const push=Math.min(1.84,(.69*scale+1.18*effort)*yieldFactor);
 if(effort>.035&&d.grounded){
   // Share the collision controller's short steering yield and support
   // shift. Never add vertical velocity to the character root.
   respond(B,dir.x*push,dir.z*push,0,h,leg?.12:.29);
   d.compress=Math.min(1,(d.compress||0)+.32*effort);
   d.absorb=Math.max(d.absorb||0,effort*(leg?.92:.51));
 }else{
   B.vel.x+=dir.x*push;B.vel.z+=dir.z*push;
   B.shove(dir,(result.blunt?.95:.76)*scale);
 }
 B.bodyHit(node,dir,Math.min(7.6,3.8*scale+4.25*effort),.18*effort);
 if(scale>.54||effort>.32)B.stagger=Math.max(B.stagger,.09+.13*k+.08*effort);
 if(A?.duel)A.duel.hit('Spine2',{x:-dir.x,y:-dir.y,z:-dir.z},scale*1.65);
 // The defender can keep an action already in progress on light contact.
 // A heavy impact instead buys the attacker room to move.
 if(!B.isPlayer&&B.ai&&!B.dummy){
  const ai=B.ai;
  ai.strafe=dir.dot(d.side)>0?1:-1;ai.strafeT=.82;
  if(scale>.54||effort>.32||B.stamina<22){
   ai.backT=.19+.18*k;ai.cd=Math.max(ai.cd,.19);
   ai.phase='guard';ai.pt=0;ai.rushT=0;
  }else if(ai.phase==='guard'&&B.stamina>34){
   ai.replyAt=now+ai.react;ai.replyUntil=ai.replyAt+.42;
  }
 }
}
