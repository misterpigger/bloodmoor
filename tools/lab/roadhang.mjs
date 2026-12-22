// where a mode/map start hangs: samples the page's stack. MODE MAP
import {boot} from './harness.mjs';
const {browser,page,ctx,start,tick}=await boot({render:!!process.env.R});
const c=await ctx.newCDPSession(page);await c.send('Debugger.enable');
c.on('Debugger.paused',async e=>{console.log('PAUSED',e.callFrames.slice(0,9).map(f=>f.functionName+':'+f.location.lineNumber).join(' < '));await c.send('Debugger.resume');});
let t=Date.now();const p=start(process.env.MODE||'team',process.env.MAP||'road').then(()=>console.log('started',Date.now()-t)).then(()=>tick(120)).then(()=>console.log('ticked',Date.now()-t));
for(let i=0;i<+(process.env.N||8);i++){await new Promise(r=>setTimeout(r,+(process.env.GAP||2500)));c.send('Debugger.pause').catch(()=>{});}
await Promise.race([p,new Promise(r=>setTimeout(r,3000))]);process.exit(0);
