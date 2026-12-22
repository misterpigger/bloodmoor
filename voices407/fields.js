// Eight bars per strain. Entries are [sixteenth, pitch, length] with rests between answers.
const tunes={
 village:[86,'D F C D Gm F A D','harp',[
 [[0,69,4],[5,65,3],[8,62,7]],[[2,65,3],[6,69,2],[8,72,5]],[[0,67,6],[8,64,3],[12,60,2]],[[0,62,9]],
 [[0,70,6],[6,69,2],[8,67,5]],[[0,65,3],[4,64,3],[8,60,7]],[[2,64,2],[4,61,6],[12,57,3]],[[0,62,12]]]],
 road:[94,'Am GM Am Em F GM Em Am','pluck',[
 [[0,69,5],[6,72,2],[8,76,6]],[[0,74,7],[10,71,4]],[[0,72,3],[3,69,5],[10,64,5]],[],
 [[0,69,3],[4,72,5],[12,77,3]],[[0,79,6],[8,74,4]],[[0,76,4],[6,71,5],[12,67,3]],[[0,69,11]]]],
 mill:[72,'Gm D Bb F Gm Eb D Gm','psaltery',[
 [[0,67,9],[11,69,4]],[[0,65,10]],[[4,70,7],[12,72,3]],[[0,69,9]],
 [[2,67,8]],[[0,63,8],[10,67,4]],[[0,65,6],[8,62,7]],[[0,67,12]]]],
 raid:[112,'D C D Bb Gm D A D','strumstick',[
 [[0,62,3],[3,65,3],[6,69,5]],[[0,67,4],[6,64,2],[8,60,4]],[[2,62,4],[8,69,4],[14,65,2]],[[0,65,6],[8,62,5]],
 [[0,67,5],[6,70,3],[12,69,3]],[[0,65,4],[4,64,4],[10,62,3]],[[0,61,5],[6,64,3],[10,69,5]],[[0,62,7]]]],
 breach:[98,'Am Am F GM Am F E Am','psaltery',[
 [[0,69,10]],[[2,76,6],[10,72,5]],[[0,69,8],[10,65,4]],[[0,67,9]],
 [[0,69,6],[8,72,6]],[[2,77,5],[10,72,4]],[[0,71,5],[6,68,7]],[[0,69,12]]]]
}
export function scores(note,beat){
 const themes={}
 for(const [key,[bpm,sequence,voice,phrases]] of Object.entries(tunes)){
  const siege=key==='breach'||key==='raid',mill=key==='mill'
  themes[key]={bpm,prog:sequence.split(' '),noFill:true,
   mix:i=>[mill?.71:.55,.82,[0,.08,.51,.89][i],i===3?.34:.86],
   play(st,t,sd,ch,i,bar){
    const strain=bar%8
    if(!st){
     note('organ',ch[0]-12,t,siege?.19:.13,sd*15,'pad')
     if(siege||mill)note('organ',ch[2]-12,t+.02,.082,sd*14,'pad')
     beat(siege?'wardrum':'drum-low',t,i===3?.65:.41)
    }
    const pulses=mill?[0,4,8,12]:siege?[0,3,6,8,12,14]:[0,4,6,10,12]
    const j=pulses.indexOf(st)
    if(j>=0){
     const n=ch[[0,2,1,2,0,1][j]]+12
     note(siege?'strumstick':'harp',n,t,j===0?.235:.134,sd*(mill?3.5:2.6),'strings')
     if(i>1&&j%2)beat(siege?'darbuka-tek':'drum-high',t,.24)
    }
    if(i===3&&(st===8||st===14&&bar%2))beat('drum-low',t,.42)
    if(i<3||strain%2===0)for(const [at,n,len] of phrases[strain])if(st===at)note(voice,n,t,voice==='psaltery'?.127:.21,len*sd,'lead')
    if(i===1&&strain%2&&st===10)note('harp',ch[2]+12,t,.125,sd*5,'strings')
   }}
 }
 return themes
}
