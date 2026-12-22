import {boot} from './harness.mjs';
const B=await boot({W:320,HH:200,query:'?x'});const {page,browser,start,tick}=B;const S=new Set();page.on('response',r=>{if(r.status()===404)S.add(r.url());});page.on('requestfailed',r=>S.add('FAIL '+r.url()));
for(const [m,k] of JSON.parse(process.env.RUNS)){await start(m,k);await tick(60,1/60);await new Promise(r=>setTimeout(r,2500));}
await page.reload();await new Promise(r=>setTimeout(r,9000));console.log([...S].join('\n')||'none');await browser.close();process.exit(0);
