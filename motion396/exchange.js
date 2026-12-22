// A healthy standing fighter yields before a disabling result. Exhaustion,
// accumulated damage and a failed recovery all erode that margin.
export function composure(f){
 const m=f.duel
 if(!m||!m.grounded||f.ragdoll||f.dummy||f.undead||f.downed)return 0
 const sat=x=>Math.min(1,Math.max(0,x))
 return sat((f.hp-12)/55)*(.42+.58*sat(f.stamina/52))*
   (1-.42*sat(f.bal.length()/.28)-.26*sat(f.stagger/.38))
}
export function wound(value,poise){
 // (Build 332) a truly good blow still fells a fresh man: the give starts later and saturates higher than it did (14 and 29)
 const excess=Math.max(0,value-22)
 return value-poise*(excess-44*Math.tanh(excess/44))
}
export function answer(f,other,now,load){
 const a=f.ai,m=f.duel
 if(!a||!m||!f.alive||f.isPlayer||f.remote||f.dummy||f.undead||f.ragdoll||
    !other?.duel||f.wrestler||f.rec||!m.grounded||load<4)return
 if(a.phase==='strike'&&load<11)return
 a.phase='guard';a.pt=0;a.rushT=0;a.chain=0
 const strong=load>27||f.stamina<26||f.hp<24
 a.backT=strong?.34:.105
 a.strafe=m.side.dot(other.vel)>.05?-1:1
 a.strafeT=.48
 a.replyUntil=0
 a.reactingUntil=now+.52
 if(strong)return
 // Reuse normal guard and reply timing. A new hit can interrupt this,
 // and the usual distance, stamina and recovery checks still apply.
 a.replyAt=now+Math.max(f.stagger,.12)+(a.react||.16)*.68
 a.replyUntil=a.replyAt+.45
 a.cd=Math.max(a.cd||0,.15)
 a.threatCd=Math.min(.09,a.threatCd||0)
}
