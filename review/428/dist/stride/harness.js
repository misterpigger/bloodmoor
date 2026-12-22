// Neck defence, retaining bands and rolled latten edges. Reuse the
// cuirass loft and blend weights so overlapping layers flex together.
export function collar({panel,tN,ribs,brass,gauss}){
 const line=a=>tN-.066*gauss(a/.56);
 const shape=(t,a)=>ribs(t,a)+.005*Math.max(0,1-Math.abs(a)/.42)**2;
 for(let i=0;i<2;i++){
   const end=tN+.035+i*.048,low=tN-.05+i*.055;
   panel({tb:low,tt:end,span:Math.PI*2,clr:.009+i*.003,
     clrF:(t,a)=>.006*(end-t)/(end-low),warp:(p,t,a)=>{
       p.y-=(.052-.013*i)*gauss(a/.77);
     },roll:{b:1,t:1},rr:.002,NU:5,NV:52,rivets:[-1,1].map((sg)=>[end-.032,sg*1.12])});
 }
 panel({tb:tN-.019,tt:tN-.007,span:2.62,clr:.019,clrF:shape,
    warp:(p,t,a)=>{p.y+=(line(a)-tN)*.76;},NU:2,NV:44,rr:.001,roll:{b:1}},brass);
}
export function harnessTrim({panel,tW,tPk,ribs,brass,gothic,gauss}){
 const edge=a=>tW+.095+(tPk-tW-.095)*Math.max(0,1-Math.abs(a)/1.22)**2.1+
    (gothic?.031*gauss((Math.abs(a)-.45)/.15):0);
 const width=gothic?.012:.009;
 const row=[-.95,-.69,-.43,-.21,0,.21,.43,.69,.95];
 // Use true parametric height for the curving plackart top line.
 panel({tb:tPk-.016,tt:tPk-.006,span:2.18,clr:.015,
    clrF:(t,a)=>ribs(edge(a),a)+width*Math.max(0,1-Math.abs(a)/.38)**2,
    contour:a=>edge(a)-tPk,NU:2,NV:64,rr:.0012,roll:{t:1},
    rivets:row.map(a=>[tPk-.013,a,a===0?.006:.0038])},brass);
}

// Short leather points securing the shoulder defence to the backplate.
// Build the heads and the keeper on the same curved surface as the leather.
export function backplate({panel,tN,ribs,brass,hide}){
 for(const sign of [-1,1]){
   const mid=Math.PI+.615*sign;
   const base=tN-.193;
   panel({tb:base,tt:tN-.006,span:.146,thc:mid,clr:.015,clrF:ribs,
     NU:6,NV:5,rr:.001,roll:{b:1}},hide);
   for(const t of [base+.019,base+.102]){
     panel({tb:t-.008,tt:t+.008,span:.16,thc:mid,clr:.017,clrF:ribs,
       NU:2,NV:5,roll:{},rivets:[[t,mid,.005]]},brass);
   }
 }
}
