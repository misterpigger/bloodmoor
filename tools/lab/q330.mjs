import {boot} from './harness.mjs';
const {browser,page,logs,tick,start}=await boot({W:320,HH:200,render:false,query:'?nohud'+(process.env.Q||'')});
await start('yard','arena');await tick(60);
console.log(JSON.stringify(await page.evaluate(async s=>await (new Function('g','P','return (async()=>{'+s+'})()'))(window.__game,window.__game.player),process.env.JS)));
console.log(logs.slice(0,5).join('\n'));await browser.close();process.exit(0);
