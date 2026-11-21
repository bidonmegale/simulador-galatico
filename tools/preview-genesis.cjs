/* Real browser capture and end-to-end check. Start Chrome with --remote-debugging-port=9223. */
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=process.env.ORBITA_PREVIEW_DIR||path.join(root,'previews');
fs.mkdirSync(out,{recursive:true});
(async()=>{
const tabs=await fetch('http://127.0.0.1:9223/json').then(r=>r.json());
const page=tabs.find(tab=>tab.type==='page'&&!tab.url.startsWith('chrome-extension://'));
if(!page)throw new Error('Abra uma aba normal no Chrome de depuração.');
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const jobs=new Map(),errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const j=jobs.get(m.id);jobs.delete(m.id);m.error?j.reject(m.error):j.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
const send=(method,params={})=>new Promise((resolve,reject)=>{jobs.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw r.exceptionDetails;return r.result.value;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const shot=async name=>{const result=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,'genese-'+name+'.png'),Buffer.from(result.data,'base64'));};
await send('Runtime.enable');await send('Page.enable');
if(!process.argv.includes('--resume')){
await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.requestAnimationFrame=()=>0;'});
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:pathToFileURL(path.join(root,'Abrir Orbita.html')).href});await wait(1500);for(let i=0;i<100;i++){if(await run('typeof openPlanetarySystem==="function"&&!!state'))break;await wait(250);}
console.log('Document',await run('({title:document.title,url:location.href,scripts:document.scripts.length,body:document.body?.innerText.slice(0,120)})'),errors.map(e=>e.exception?.description||e.text));
await run("(async()=>{await openPlanetarySystem('sun');await api('control',{paused:true});window.Worker=undefined;const earth=state.bodies.find(b=>b.name==='Terra'),moon=state.bodies.find(b=>b.name==='Lua');await api('collision-launch',{target:earth.id,source:moon.id,speed:12,angle:25});await api('control',{paused:true});window.testNow=performance.now();render(testNow);})()");
await shot('encontro');
await run("(()=>{for(let i=0;i<100&&!localSimulation.state.collision_count;i++)localSimulation.advance(.01);acceptState(localSimulation.request('state'));render(testNow+=100);})()");
await run(`window.cinemaAdvance=(seconds)=>{const draw=planetRenderer.drawGenesis;planetRenderer.drawGenesis=()=>{};for(let i=0;i<Math.round(seconds*10);i++){localSimulation.advance((genesis.rate(state)||.0001)*.1);acceptState(localSimulation.request('state'));state.paused=false;genesis.render(ctx,width,height,testNow+=100);}planetRenderer.drawGenesis=draw;state.paused=true;render(testNow+=1);};`);
await run('cinemaAdvance(.2)');await shot('contato');
await run('cinemaAdvance(1.8)');await shot('ruptura');
await run('cinemaAdvance(4)');await shot('expansao');
await run('cinemaAdvance(10)');await shot('disco');
await run(`window.evolveUntil=async(fraction)=>{
 const draw=planetRenderer.drawGenesis;planetRenderer.drawGenesis=()=>{};
 for(let i=0;i<650&&Number($('genesis-progress').value)<fraction;i++){
  genesis.render(ctx,width,height,testNow+=100);await new Promise(r=>setTimeout(r,0));
 }
 planetRenderer.drawGenesis=draw;render(testNow+=1);
};`);
await run(`(async()=>{await api('time-jump',{years:24});await $('genesis-evolve').onclick();await evolveUntil(.43);})()`);await shot('acrecao');
}
await run(`(async()=>{await api('control',{paused:true});const time=state.time;const yaw=$('genesis-camera').textContent;render(testNow+=400);if(time!==state.time)throw new Error('Pause moved the calendar');$('genesis-camera').click();render(testNow+=1);if($('genesis-camera').textContent===yaw)throw new Error('Camera toggle failed');$('genesis-camera').click();await api('control',{paused:false});await evolveUntil(.87);})()`);await shot('fusao');
await run(`(async()=>{await evolveUntil(1);const draw=planetRenderer.drawGenesis;planetRenderer.drawGenesis=()=>{};for(let i=0;i<55;i++){genesis.render(ctx,width,height,testNow+=100);await Promise.resolve();}planetRenderer.drawGenesis=draw;await api('state');render(testNow+=1);})()`);await shot('luas');
console.log('Outcome',await run('({phase:$("genesis-phase").textContent,time:state.time,moons:$("genesis-moons").textContent,paused:state.paused,webgl:planetRenderer.available})'));
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await wait(100);await run('render(testNow+=1)');await shot('mobile');
console.log('Mobile layout',await run('({width:innerWidth,content:document.documentElement.scrollWidth})'));
if(await run('document.documentElement.scrollWidth>innerWidth'))throw new Error('Mobile horizontal overflow');
console.log('Errors',JSON.stringify(errors));if(errors.length)throw new Error('Browser errors');
await run('$("genesis-exit").click()');console.log('Closed',await run('!genesis.active'));
ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
