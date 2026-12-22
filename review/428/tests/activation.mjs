import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const source=readFileSync(new URL('../dist/motion400/effort.js',import.meta.url),'utf8')
const {effortStep,loadInjury}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const dot=()=>0
function trial(rate,injured=false){
 const step=1/rate
 const f={duel:{feet:[{phase:1,pitch:.25,supported:true},{phase:.4,pitch:.1,supported:false}],side:{},gait:{running:.85,stride:1,count:1},bracing:.8,catchLoad:.83,strokeLoad:.91},ctrl:{z:.65},bal:{dot},balV:{dot},limbF:()=>0,alive:true,bones:{},mainArm:'R',commit:true,thrust:true,stamina:89}
 if(injured)loadInjury(f,{zone:'legL',ba:'LeftUpLeg'},1,'cut')
 for(let j=0;j<rate*.6;j++)effortStep(f,step)
 const m=f.effort,force=m.L.fibers[0].force
 assert(m.L.brace>m.R.brace && m.R.armForce>m.L.armForce)
 assert(m.L.fibers[0].l<m.L.fibers[0].rest)
 const base=m.L.fibers[0].l
 f.duel.feet[0].phase=.5;f.duel.catchLoad=0
 for(let j=0;j<rate;j++)effortStep(f,step)
 assert(m.L.fibers[0].l>base)
 assert(m.shape.every(x=>x>=0&&x<=1))
 return force
}
const rates=[60,90,120,240]
const forces=rates.map(x=>trial(x))
assert(Math.max(...forces)-Math.min(...forces)<.02)
for(const [i,n] of rates.entries())assert(trial(n,true)<forces[i])
console.log('Muscle load, release, injury and time step checks passed')
