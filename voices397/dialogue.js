// Excerpts from the cast performances listed in ../voices394/credits.txt.
// A role is one performer. No pitch shifting, splicing words or cross-casting.
import {lineFor as storyLine,recording as storyRecording} from '../voices393/dialogue.js'
export const captions={
 hit:'Another hit. What say you?',third:'Come, for the third.',nay:'Nay, come again.',
 lord:'Come, my lord.',again:'Well, again.',touch:'A touch, I do confess.',say:'Say you so?',have:'Have at you now!',
 face:'Tyrant, show thy face!',turn:'Turn, hell-hound, turn!',words:'I have no words. My voice is in my sword.',yield:'Then yield thee!',hell:'Show thy face!',
 avoid:'Of all men else I have avoided thee.',labour:'Thou losest labour.',refuse:'I will not yield.',last:'Yet I will try the last.',alarm:'Ring the alarum bell!',harness:"At least we’ll die with harness on our back.",liar:'Liar and slave!',cry:'Wherefore was that cry?',
 grave:'The grave doth gape, and doting death is near.',defy:'I thee defy again.',pays:'Base is the slave that pays.',name:'What is thy name?',fist:'Give me thy fist!',
 quarrel:'Let it be a quarrel between us.',hang:'Thou dar’st as well be hanged.',keep:'Keep thy word.',challenge:'And thus I challenge it.',
 breach:'On, on, on, on, on! To the breach, to the breach!',dog:'How now, sir! You villain!'
}
const cast={
 hamlet:{ahead:'hit',rise:'nay',decider:'third',wait:'nay'},
 laertes:{open:'lord',trailing:'again',decider:'have',hurt:'touch',rush:'have',leading:'say',duel:'lord'},
 macduff:{open:'hell',blade:'words',back:'turn',ahead:'yield',empty:'yield',lost:'face',wait:'face',rise:'turn'},
 macbeth:{open:'avoid',leading:'labour',trailing:'refuse',decider:'last',low:'refuse',rise:'labour',raid:'alarm',plate:'harness',lost:'cry',hurt:'liar'},
 pistol:{open:'name',tavern:'pays',trailing:'defy',leading:'grave',decider:'defy',close:'fist',wait:'grave'},
 williams:{open:'quarrel',trailing:'challenge',leading:'hang',wait:'keep',back:'hang'},
 bardolph:{open:'breach'},gower:{open:'dog'}
}
const audio=new Map(),roles=new WeakMap(),used=new Set()
const keys=new Map(Object.entries(captions).map(([k,v])=>[v,k]))
const pool=['laertes','macduff','williams','hamlet','macbeth','pistol']
let cursor=Date.now()%pool.length,lastPlayer,probe=0,next=0,down=false
function part(f,map){
 const identity=f.entrant||f
 if(!roles.has(identity)){
  const n=cursor++
  const pick=map==='tavern'?['pistol','gower','williams'][n%3]:
   map==='breach'?'bardolph':map==='raid'?'macbeth':
   map==='crypt'?['macduff','macbeth'][n%2]:pool[n%pool.length]
  roles.set(identity,cast[pick])
 }
 return roles.get(identity)
}
export function lineFor(group,f){
 // Keep the quest speakers' individual hints and their matching voices.
 const m=f.ai?.mind
 if(m&&(m.dark||m.keyman||m.mood==='cult'||m.mood==='peace'||m.mood==='wary'||m.mood==='yield'||m.spoke)){
  const line=storyLine(group,f)
  return allowed(line)?line:undefined
 }
 const c=part(f,'crypt')
 const id=group==='lost'?c.lost:group==='hurt'?c.hurt:group==='win'?c.ahead:c.open
 return captions[id]
}
// Quest actors use a separate clip library, including an old wait line.
function allowed(text){return !!text&&!/\bcome[\s,]+on\b/i.test(text)}
export function recording(ac,f,text){
 if(!allowed(text))return null
 const id=keys.get(text)
 if(!id)return storyRecording(ac,f,text)
 if(!audio.has(id)){
  audio.set(id,fetch(new URL('../voices394/'+id+'.mp3',import.meta.url)).then(r=>{
   if(!r.ok)throw Error(r.status)
   return r.arrayBuffer()
  }).then(data=>ac.decodeAudioData(data)).catch(()=>{audio.delete(id);return null}))
 }
 return audio.get(id)
}
export function conversation(p,fighters,t,map,busy,run){
 if(p!==lastPlayer||t<probe-1){lastPlayer=p;probe=t;next=t+.25;down=false;used.clear()}
 if(t<probe||run?.after||run?.over)return
 probe=t+.1
 const rising=down&&!p.ragdoll&&!p.rec
 down=!!(p.ragdoll||p.rec)
 let f=null,d=12
 for(const a of fighters){
  if(a===p||!a.alive||a.dummy||a.undead||a.remote||a.ragdoll||a.rec||a.ai?.target!==p)continue
  const gap=a.pos.distanceTo(p.pos)
  if(gap<d){d=gap;f=a}
 }
 if(!f)return
 const role=part(f,map)
 if(f.voiceState?.player!==p)f.voiceState={player:p,met:false,hp:f.hp,other:p.hp,seen:t,d,away:0,close:0,hits:0}
 const h=f.voiceState,hurt=h.hp-f.hp>7,hit=h.other-p.hp>7
 const held=p.fists?.L?.grab?.B===f||p.fists?.R?.grab?.B===f||p.offG?.grab?.B===f
 const armed=!!p.sword&&p.sword.def?.kind!=='fist',dropped=h.armed&&!armed
 const rush=d<2.6&&h.d-d>.21
 if(hit)h.hits++
 h.close=held?h.close+.1:0
 h.away=d>3.4&&d>h.d+.12?h.away+.1:0
 h.hp=f.hp;h.other=p.hp;h.d=d;h.armed=armed
 if(down||busy||t<next)return
 const duel=run?.mode==='duel'&&f.entrant===run.b
 const score=duel&&run.round>1?(run.sb>run.sa?'leading':run.sb<run.sa?'trailing':'decider'):null
 let id
 if(!h.met&&t-h.seen<1.6&&p.hp>=98&&f.hp>=98){
  const blade=['sword','longsword','arming','falchion','rapier'].includes(f.sword?.def?.id)||f.sword?.def?.kind==='blade'
  id=(score&&role[score])||role[map]||(blade&&role.blade)||(f.armor?.body?.def?.cls==='plate'&&role.plate)||(duel&&role.duel)||role.open
 }else if(rising)id=role.rise
 else if(hurt)id=f.hp<30?role.low||role.hurt:role.hurt
 else if(hit&&(role.ahead!=='hit'||h.hits>=2))id=role.ahead
 else if(dropped&&map!=='tavern')id=role.empty
 else if(h.close>.35)id=role.close
 else if(h.away>.4)id=role.back
 else if(rush)id=role.rush
 else if(d>3.5&&t-h.seen>12)id=role.wait
 h.met=true
 if(!id||used.has(id))return
 used.add(id);next=t+4.8
 return [f,captions[id],id]
}
