const $=id=>document.getElementById(id)
const data={
 run:["Running", "Watch one stride through three situations. Each run starts in the gameplay camera. Use Sideline to check the trailing leg.", "From rest|Start from a standstill and coast back to a walk.", "Walk into a sprint|Watch the change of pace and how the leading boot comes down.", "Cut right|Break diagonally in mid-stride and straighten out."],
 kick:["One kick control", "Watch recovery lets the fighter stand unaided. Kick on rise tests a follow-up against the moving body. Fight back starts an unarmed duel against an active opponent. Press F to kick. Sprint forward with Shift + W before pressing F for a running kick. Jump with Space and press F in the air for a jumping kick.", "Heel stamp|Over a fallen opponent, lift the heel and transfer weight through the sole.", "Knee inside guard|The shin folds when the opponent crowds the kicking leg.", "Driving push|An upright target at long reach takes a stronger push at full extension.", "Low driving kick|With a fallen opponent farther out, the boot travels forward and down.", "Running kick|Build speed, plant the support foot and drive through the target.", "Jumping kick|Leave the ground first. Tuck the free leg and extend the boot in flight."],
 impact:["Contact and recovery", "The attacker goes for the same front kick. The opponent’s stance and offset change. Off-centre contact produces more rotation, while a square hit compresses the knees.", "Square|Both fighters face each other directly.", "Turned right|A small lateral offset with the guard angled.", "Outside shoulder|Greater offset and a steeper angle. A miss is possible."],
 player:["Player camera", "All three use the game’s camera with a sparring partner four metres ahead. Choose Through eyes for first person or Take control to walk and fight.", "Original height|Baseline fighter, weapon and collision scale.", "Five percent taller|Intermediate scale.", "Ten percent taller|Default for every trial and match."],
 village:["Village", "The market hall and watchtower now share the square. Take control to try the route under the rafters.", "Market square|The open west hall gives you a covered route. Stalls break up the opposite side."],
 crypt:["Crypt", "Each descent cycles through all three halls. The pier bays are open so you can circle between the tombs. These views isolate each layout.", "Processional hall|A broad open floor with three transverse arches and tombs against the side aisles.", "Chantry|Paired tombs narrow the central route. Take a side aisle to get behind the other fighter.", "Double ambulatory|Two parallel arcades on each side, with a row of tombs dividing the outer routes."],
 ship:["Mutiny", "The merchant hull is selected. Enter the scene on deck, facing the other fighter.", "Merchantman|44 × 10.6 metres with the cargo staggered along both rails."],
 tavern:['Tavern','The room gets wider while retaining the stairs, gallery and bar.','Close hall|32 m across.','Long hall|35.2 m across.','Guild hall|38 m across.'],
 mill:["Mill", "The wider hall retains the split stores. Both outer hoppers are pulled back from the central lane.", "Split stores|Play Mill launches battle royale. The live scene is a two-person scale check."],
 raid:["Raid", "Choose the objective. Open Tactics for the cart route. In C, the bound coffer can decide the match even if both ordinary boxes are still at home.", "Quick raid|One target per side. Take their only coffer home. 5 s respawns.", "Sally|Two boxes. 64 m between walls and 8 s respawns.", "Siege|70 m between walls. Two boxes or hold the marked coffer in your vault. 15 s respawns."],
 road:["Road", "Stay beside the shafts to help pull the cart faster. Watch the breaks in the fences and the road behind you.", "Vanguard|124 m escort. Raiders come from ahead or the flanks.", "Pincer|135 m escort. The second group doubles back behind the cart.", "Rearguard|149 m escort. More men approach from behind, except at the fallen tree."],
 blade:["Steel on steel", "The combined mass of both blades selects the sound automatically. Each reel moves from light contact to a hard stop.", "Arming swords|2.3 kg combined. Brief contact and a short tail.", "Longswords|3.2 kg combined. A second edge rings just behind the first.", "Greatswords|6.4 kg combined. A heavier impact followed by a scrape."],
 boot:["Footsteps", "Four walking steps on earth, then seven running steps on sand. Only the sand has a brief scuff.", "Hard sole|Bright contact with the most audible sand.", "Leather|Softer heel and a quiet scuff.", "Heavy boot|Low heel with barely audible sand."],
 score:["Music", "Listen to ten seconds per map in the reel, or play a full piece below. The Arena crowd reacts to the fight even with the score off.", "No score|Only voices, movement and the environment.", "Map scores|Milán in the menu and a piece for each map. The Yard and Arena stay unscored.", "Include the arenas|Play the Yard and Arena pieces during fights too."],
}

const keys=Object.keys(data),abc=['A','B','C'],maps=keys.slice(4,-3),sound=keys.slice(-3)
const names={run:'Run',kick:'Kick',impact:'Impacts',player:'Fighters',village:'Maps',blade:'Clashes',boot:'Footsteps',score:'Music'}
let picks={player:'C'}
try{picks=Object.assign(picks,JSON.parse(localStorage.getItem('moor417')||'{}'))}catch{}
const live=['run','kick','impact','player','village','mill','ship','crypt'],fixed={village:'B',ship:'B',mill:'C',tavern:'B',raid:'B',road:'B'},scenes=['run','kick','impact','blade',...Object.keys(fixed)];
const audio=new Audio(),modal=$('modal')
let key='player',listen=''
function link(place){
 const params=new URLSearchParams()
 if(maps.includes(place))params.set('place',place)
 else params.set('duel','')
 keys.filter(k=>k!=='kick').forEach(k=>params.set('v_'+k,fixed[k]||picks[k]||(['player','run','impact'].includes(k)?'C':'B')))
 return 'play.html?'+params
}
function button(txt,action,on=false){
 const el=document.createElement('button');el.textContent=txt;el.onclick=action;el.classList.toggle('on',on);return el
}
function summary(){return keys.filter(k=>picks[k]).map(k=>data[k][0]+' '+picks[k]).join(', ')}
function save(){
 try{localStorage.setItem('moor417',JSON.stringify(picks))}catch{}
 const n=keys.filter(k=>picks[k]).length
 $('count').textContent=n+' of '+(keys.length-scenes.length)+' selected'
 $('review').textContent='Your picks ('+n+')'
 $('start').href=link(key)
 $('start').textContent=maps.includes(key)?'Play '+data[key][0]+' ↗':'Play your mix ↗'
 $('status').textContent='Market village · Merchantman · Split stores · Automatic blade sounds'
 document.querySelectorAll('article').forEach((a,i)=>{
 if(scenes.includes(key))return;const chosen=picks[key]===abc[i];a.classList.toggle('pick',chosen)
 const b=a.querySelector('.choose')
 b.classList.toggle('gold',chosen);b.setAttribute('aria-pressed',chosen);b.textContent=chosen?'✓ '+abc[i]+' picked':'Pick '+abc[i]
 })
 for(const b of document.querySelectorAll('[data-k]'))b.classList.toggle('done',!!picks[b.dataset.k])
}
function textCopy(){
 if(!summary()){ $('status').textContent='Pick a version first.';return }
 const t=summary()
 navigator.clipboard?.writeText(t).then(()=>{$('status').textContent='Copied. Paste your choices into chat.';if($('msg'))$('msg').textContent='Copied'}).catch(()=>review(true))||review(true)
}
function review(select=false){
 if(!modal.open)modal.showModal()
 $('modalTitle').textContent='Your mix'
 $('large').innerHTML='<p>Kicks and reactions are situational. The default mix includes map music and quiet arenas. Play a match, then paste your choices back into chat.</p><textarea id="chosen" readonly></textarea><div class="row"><select id="where" aria-label="Test map"><option value="duel">1v1 · Yard</option>'+maps.map(k=>'<option value="'+k+'">'+data[k][0]+'</option>').join('')+'</select><a class="gold" id="test">Play your mix ↗</a><button id="msg">Copy picks</button></div><p class="note">Selections stay in this browser. The trial uses a separate game save.</p>'
 $('chosen').value=summary()||'No picks yet.'
 $('where').value=maps.includes(key)?key:'duel'
 $('where').onchange=()=>$('test').href=link($('where').value)
 $('where').onchange();$('msg').onclick=textCopy
 if(select)$('chosen').select()
}
function stop(){audio.pause();listen='';document.querySelectorAll('.listen').forEach((b,i)=>{b.textContent='▷ Hear '+abc[i];b.classList.remove('audible')})}
function hear(i){
 const same=listen===abc[i];stop();if(same)return
 listen=abc[i];audio.src=key+listen+'.mp3';audio.volume=.8
 const b=document.querySelectorAll('.listen')[i];b.textContent='■ Stop';b.classList.add('audible')
 audio.play().catch(e=>{if(e.name!=='AbortError'){$('hint').textContent='Playback failed. Try opening the page in Chrome.';stop()}})
}
audio.onended=stop
function show(k,a=''){
 history.replaceState(null,'','#'+k)
 stop();key=k;records(k);$('cards').replaceChildren()
 const snd=k==='boot'||k==='blade',map=maps.includes(k)
 $('title').textContent=data[k][0];$('detail').textContent=data[k][1]
 $('tabs').replaceChildren();$('angles').replaceChildren();$('stage').replaceChildren()
 for(const [id,title] of Object.entries(names)){
 const b=button(title,()=>show(id),id===k||map&&id==='village')
 if(id!=='village')b.dataset.k=id
 $('tabs').append(b)
 }
 if(map)for(const id of maps){const b=button(data[id][0],()=>show(id),k===id);b.dataset.k=id;$('stage').append(b)}
 $('hint').textContent=snd?'Only one sample plays at a time.':k==='score'?'Select a track below to listen.':''
 const studio=$('studio');studio.replaceChildren();studio.hidden=true
 const watch=(v)=>{
   const u=new URL(link(k),location.href)
   u.searchParams.set('study',k);u.searchParams.set('take',v)
   if(k==='crypt'||k==='player')u.searchParams.set('v_'+k,v)
   return u.href
 }
 const playTake=v=>{
   studio.hidden=false;studio.replaceChildren()
   const row=document.createElement('div');row.className='row'
   const full=document.createElement('a');full.href=watch(v);full.textContent='Open full screen ↗';full.className='gold'
   row.append(full,button('Close view',()=>{studio.replaceChildren();studio.hidden=true}))
   const screen=document.createElement('iframe');screen.title=data[k][0]+' '+v;screen.src=watch(v)
   studio.append(row,screen);studio.scrollIntoView({block:'nearest'})
 }
 if(fixed[k])$('hint').textContent='';else if(live.includes(k))$('hint').textContent='Live scenes load one at a time. Use A, B and C in the scene to change takes. Replay restarts it.'
 if(k==='kick'){
   const replay=document.createElement('a')
   replay.href='clips/air423.mp4';replay.style.color='#e4bf82'
   replay.textContent='Compare airborne posture at ⅓ speed'
   $('hint').append(' · ',replay)
 }
 $('cards').classList.toggle('single',!!fixed[k])
 ;(k==='kick'?[...abc,'D','E','F']:k==='run'?['C','A','B']:abc).forEach(v=>{
 const i='ABCDEF'.indexOf(v)
 if(fixed[k]&&v!==fixed[k])return
 const [title,desc]=data[k][fixed[k]?2:i+2].split('|'),card=document.createElement('article')
 card.innerHTML='<div class="art"><span>'+v+'</span></div><div class="copy"><h3>'+title+'</h3><p>'+desc+'</p></div>'
 const art=card.firstChild,copy=card.lastChild
 if(live.includes(k)){
   const a=document.createElement('a');a.className='studyLink';a.href=watch(v);a.textContent='▶ '+(k==='player'?'Player view ':'Watch ')+v
   a.onclick=e=>{if(e.metaKey||e.ctrlKey)return;e.preventDefault();playTake(v)};copy.append(a)
 }
 if(!snd){
   art.remove()
   const mark=document.createElement('div');mark.className='take';mark.textContent=fixed[k]?'SELECTED LAYOUT':'TAKE '+v;copy.prepend(mark)
 }else if(snd){
 const w=document.createElement('div');w.className='wave'
 for(const n of waves[k==='score'?(i?'scoreC':'scoreB'):k+v]){let bar=document.createElement('i');bar.style.height=n+'%';w.append(bar)}
 art.prepend(w);art.onclick=()=>hear(i);art.style.cursor='pointer'
 const b=button('▷ Hear '+v,()=>hear(i));b.className='listen';copy.append(b)
 }
 if(fixed[k]&&!live.includes(k)){
   const goto=document.createElement('a');goto.href=link(k);goto.className='studyLink';goto.textContent='Play '+data[k][0]+' ↗';copy.append(goto)
 }
 if(scenes.includes(k)){$('cards').append(card);return}
 const b=button('',()=>{if(picks[k]===v)delete picks[k];else picks[k]=v;save()});b.className='choose';copy.append(b);$('cards').append(card)
 })
 $('next').textContent=k==='score'?'Review mix →':'Next · '+data[keys[keys.indexOf(k)+1]][0]+' →'
 save()
}
const tracks=[
 [
  "ship",
  "Pull Against the Tide",
  "Rowing calls answered by low brass"
 ],
 [
  "colosseum",
  "The Victor’s Gate",
  "Optional trumpet signals and kettledrums"
 ],
 [
  "raid",
  "At Pike’s Length",
  "Field drum and pipe calls"
 ],
 [
  "tavern",
  "Benches Aside",
  "Galilei’s Saltarello with hand drums"
 ],
 [
  "crypt",
  "The Last Office",
  "Dies irae over a deep organ pulse"
 ],
 [
  "mill",
  "The Third Tooth",
  "Three against two on the mill wheel"
 ],
 [
  "village",
  "Ring the Watch",
  "Arbeau’s pavane as a street march"
 ],
 [
  "pit",
  "Five Below",
  "Opposing drums in five beats"
 ],
 [
  "road",
  "Break for the Ford",
  "A gallop under O Mistress Mine"
 ],
 [
  "arena",
  "The Master’s Measure",
  "Optional plucked strings and frame drums"
 ],
 [
  "breach",
  "Bring Up the Ram",
  "Siege drums and short trumpet calls"
 ],
 [
  "county",
  "Under Levy",
  "Dowland with a marching pulse"
 ],
 [
  "menu",
  "Pavana II, reprise",
  "Luis de Milán · Menu theme"
 ]
]
function records(k){
 const box=$('records');box.querySelector('audio')?.pause();box.replaceChildren()
 if(k!=='score')return
 const deck=document.createElement('section'),player=document.createElement('audio')
 player.controls=true;player.preload='none';player.volume=.6
 const name=document.createElement('strong');name.textContent='Track player'
 const sample=(label,id)=>{
   const a=document.createElement('a');a.textContent=label;a.href='war421/'+id+'.mp3'
   a.onclick=e=>{
     e.preventDefault();name.textContent=label;player.src=a.href
     for(const c of box.querySelectorAll('button'))c.classList.remove('on')
     player.play().catch(err=>{if(err.name!=='AbortError')name.textContent='Select play to listen'})
   }
   return a
 }
 const list=document.createElement('small')
 list.textContent='Mutiny · Raid · Tavern · Crypt · Mill · Pit · Arena'
 deck.append(name,player,sample('▶ Compare seven maps','listen'),list,sample('▶ Arena crowd without music','stands'));box.append(deck)
 for(const [id,title,desc] of tracks){
  const row=document.createElement('section'),copy=document.createElement('div')
  const b=button('▶',()=>{
   name.textContent=title;player.src=id==='menu'?'scores/menu.mp3':'war421/'+id+'.mp3'
   player.play().catch(e=>{if(e.name!=='AbortError')name.textContent='Select play to listen'})
   for(const c of box.querySelectorAll('button'))c.classList.toggle('on',c===b)
  })
  b.setAttribute('aria-label','Play '+title)
  const venue=({pit:'Pit',arena:'Yard',colosseum:'Arena',breach:'Breach',county:'Parish',menu:'Menu'})[id]||data[id][0]
  copy.innerHTML='<strong>'+title+'</strong><small>'+venue+' · '+desc+'</small>'
  row.append(b,copy);box.append(row)
 }
 const credit=document.createElement('a')
 credit.href='https://elevenlabs.io/';credit.textContent='Rigging and crowd gasp by ElevenLabs'
 box.append(credit)
}
$('review').onclick=()=>review()
$('copy').onclick=textCopy
$('next').onclick=()=>{key==='score'?review():show(keys[keys.indexOf(key)+1]);window.scrollTo(0,0)}
$('modal').onclose=()=>$('large').replaceChildren()
$('close').onclick=()=>modal.close()
window.onpagehide=stop
show(keys.includes(location.hash.slice(1))?location.hash.slice(1):'player')
