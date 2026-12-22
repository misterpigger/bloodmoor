// Two answering strains. Dashes sustain, dots leave space for the room.
// Pitches are scale degrees in D minor, with a raised seventh at cadences.
const pitches=[57,60,62,64,65,67,69,70,72,74,76,77]
const book={
 lists:[97,'D C F Gm Bb Gm A D F C D Bb Gm D A D',
 '2--.46-5 3-1-.35- 46-8--64 5---..32 4-2-1-24 5-7--54. 30--.3-- 2-----.. .68-9--8 5-3-1--- 2-4-62-- 7-64--.. 5-2-57-5 64-2--43 0--3-0-- 2-------'],
 menu:[72,'D F C D Bb Gm A D',
 '2--.4-56 8---6-4- 3-5-.1-- 2------- 7--6-4-2 5---.24- 3-0----- 2-----..'],
 tavern:[138,'D C F A D Gm A D F C Gm D Bb Gm A D',
 '246-54 31-135 468-64 3--0-- 646942 57542- 303-43 2---.0 468986 535-31 257-75 64-2-- 74-742 52-45- 360-3- 2-----'],
 sea:[106,'D D C D F C A D',
 '2--426 4-2--- .135-3 2--0-- 468-64 5-3-1- 03-630 2-----'],
 pit:[86,'D Bb D A Gm D A D',
 '0---..2- 4-2----- .6--4-2- 3------- 5---2-.. 0---4-2- 30---.3- 2-------'],
 battle:[112,'D Gm F C Bb Gm A D',
 '2-26---4 5--7-52- 4-86--4- 35--.1-- 72--4--2 5-57--5- 03--6-3- 2----.00'],
 arena:[118,'F C D Bb Gm D A D',
 '468---64 5---3-1- 2-46--9- 7---4--- 52--5-7- 6-4-2--4 3---0-3- 2-------'],
 crypt:[56,'D D Bb Gm D D A D',
 '........ ....2--- 4------- ..5----- ........ 6----4-- 3------- 2-------']
}
const strains={
 lists:'9--864-- 5--3-1-- 46-8---6 75--2--- 4---.674 52---57- 6-30--3- 2-------'.split(' '),
 pit:'2----.0- 4---2--- 6--4---- 3--0---- 5---7-5- 6-42---- 30------ 2-------'.split(' '),
 arena:'8-69--86 53--1--- 2--49-64 7---42-- 5-72--5- 6-42--0- 3-60--3- 2-------'.split(' ')
}
export function ensemble(note,hit){
 const take=new URLSearchParams(location.search).get('v_score')

 const themes={}
 for(const [name,[bpm,sequence,line]] of Object.entries(book)){
  const bars=line.split(' '),steps=bars[0].length*2
  const crypt=name==='crypt',dance=name==='tavern',sea=name==='sea',quiet=name==='menu',pit=name==='pit'
  themes[name]={bpm:Math.round(bpm*(take==="A"?.82:take==="C"?1.13:1)),steps,noFill:true,prog:sequence.split(' '),
   mix:i=>crypt?[.78,.44,i===3?.38:0,.51]:quiet?[.64,.78,.2,.91]:
    [.54,.94,i<2?(dance?.56:.24):i===2?.62:.87,i===3?(dance?.71:.43):.92],
   play(st,t,sd,ch,i,bar,round=1){
    if(take==='A'||take==='C'){
      const light=take==='A'
      if(!st){
        if(light)note('organ',ch[0]-12,t,.136,sd*(steps-.4),'pad')
        note('harp',ch[0],t,.29,sd*6,'strings')
        if(!light||bar%2===0)hit(light?'drum-low':'wardrum',t,light?.36:.52)
      }
      if(light){
        if(st===6||st===steps-2&&bar%2===0)note('harp',ch[st===6?2:1],t,.21,sd*4,'lead')
        if(st===4&&bar%4===2)note('bell',74,t,.065,sd*9,'strings')
      }else{
        if(st===steps-4||st===3&&bar%2)hit('darbuka-doum',t,.39)
        if(st===6||st===steps-2&&bar%4===3)hit('drum-high',t,.36)
        const pulse=[0,3,6,8,11,14].indexOf(st)
        if(pulse>=0&&!(bar%4===3&&pulse>3))note('strumstick',ch[[0,2,1,2,0,1][pulse]]+(pulse===3?12:0),t,pulse===0?.34:.24,sd*2.8,'lead')
      }
      return
    }
    const alt=strains[name]&&((bar>>3)+(name==='lists'?round-1:0))%2===1
    const row=alt?strains[name][bar%8]:bars[bar%bars.length],turn=bar%4,answer=bar%16>=8
    if(!st){
     if(!dance&&(!crypt||bar%2===0)){
      note('organ',ch[0]-12,t,crypt?.22:.155,sd*steps*(crypt?1.86:.97),'pad')
      note('organ',ch[2]-12,t+.042,.086,sd*steps*.95,'pad')
     }
     if(!crypt||i===3&&turn===0)hit(pit||crypt?'wardrum':'drum-low',t,sea?.58:.47)
    }
    if(crypt){
     if(st===10&&turn===1)note('bell',74,t,.058,sd*10,'strings')
     if(st===6&&i>1)note('harp',ch[0],t,.22,sd*6,'strings')
    }else{
     if(!st||st===(steps>>1)&&turn!==3)
       note('harp',ch[st?2:0],t,st?.115:.18,sd*4,'strings')
     if(dance&&(st===4||st===8))hit('tambourine-hit',t,st===4?.21:.12)
     if(sea&&st===6)hit('drum-high',t,.31)
     if(!pit&&i>1&&(st===steps-4||st===6&&steps===16))hit('darbuka-doum',t,.32)
     if(i===3&&turn===3&&(st===steps-2||st===steps-1))hit('drum-high',t,.22)
    }
    if(st%2)return
    const j=st/2,p=pitches[row[j]]
    if(!p||i===3&&j>=5&&!dance&&turn!==3)return
    let len=1
    while(row[j+len]==='-')len++
    const pipe=(dance||quiet||sea)&&!answer
    note(pipe?'recorder':'harp',p+(pipe?12:0),t,pipe?.147:crypt?.17:.285,sd*(2*len-.18),'lead')

   }}
 }
 return themes
}
