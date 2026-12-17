/* Chrome --remote-debugging-port=9223, then node tools/preview-genesis.cjs [out] [Lua|Marte].
   Drive the actual standalone and advance the presentation clock between captures.
   Only intermediate paint calls are skipped, never a physics step or a conjunction. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=process.argv[2]||process.env.ORBITA_PREVIEW_DIR||path.join(root,'previews');
const source=process.argv[3]||'Lua';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const tabs=await fetch('http://127.0.0.1:9223/json').then(r=>r.json());
 const url=pathToFileURL(path.join(root,'Abrir Galaxy Simulator.html')).href;
 const page=tabs.find(tab=>tab.type==='page'&&(tab.url===url||tab.url==='about:blank'));
 assert(page,'Abra uma aba em branco no Chrome de depuração.');
 const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let id=0;const jobs=new Map(),errors=[];
 ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.id){const j=jobs.get(m.id);jobs.delete(m.id);m.error?j.reject(m.error):j.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);
 };
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  jobs.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
 });
 const run=async expression=>{
  const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result.value;
 };
 const resize=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const shot=async name=>{
  if(process.argv.includes('--final')&&!['luas','mobile'].includes(name))return;
  if(process.argv.includes('--after')&&!['disco','chuva','acrecao','fusao','luas'].includes(name))return;
  if(process.argv.includes('--contact')&&!['encontro','contato','ruptura','pluma','mobile','expansao'].includes(name))return;
  const info=await run(`(()=>{resize();render(testNow);return [state.time,$('genesis-phase').textContent,planetRenderer.available,planetRenderer.error?.message||'',document.documentElement.scrollWidth<=innerWidth]})()`);
  console.log(name,...info);assert(info[2]&&!info[3]&&info[4]);
  const result=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(out,'genese-'+name+'.png'),Buffer.from(result.data,'base64'));
 };
 await send('Runtime.enable');await send('Page.enable');
 await resize(1280,800);
 await send('Page.navigate',{url});
 await wait(250);
 for(let i=0;i<180;i++){
  if(await run("typeof state!=='undefined'&&!!state&&!$('galaxy-loading').open"))break;
  await wait(150);
 }
 await run(`(async()=>{
   const frame=requestAnimationFrame.bind(window);
   window.requestAnimationFrame=callback=>callback.name==='render'?0:frame(callback);
   await openPlanetarySystem('sun');
   const earth=state.bodies.find(b=>b.name==='Terra');
   await api('reset');await api('control',{paused:true});enterSystem(earth.id);following=true;selected=earth.id;
   cameraTransition=null;distance=targetDistance=earth.radius/AU*4;
   await labUI.open(earth.id);$('lab-tab-experiments').click();$('lab-collision-action').open=true;
   window.testNow=performance.now();performance.now=()=>testNow;
   $('collision-source').value=state.bodies.find(b=>b.name===${JSON.stringify(source)}).id;
   $('collision-source').onchange();$('collision-speed').value='12';$('collision-angle').value='25';
   await $('collision-cinema').onclick();
   if(!genesis.active)throw Error($('collision-feedback').textContent);
   window.tickCinema=async(count,until)=>{
     const draw=planetRenderer.drawGenesis;planetRenderer.drawGenesis=()=>{};
     try{
      for(let i=0;i<count;i++){
       testNow+=100;
       if(genesis.rate(state)>0)await api('state');
       genesis.render({},width,height,testNow);
       await queue;await Promise.resolve();
       if(until?.())return;
      }
     }finally{planetRenderer.drawGenesis=draw;}
   };
  })()`);
 await run('tickCinema(14)');await shot('encontro');
 await run('tickCinema(150,()=>!!state.collision_count)');await run('tickCinema(3)');await shot('contato');
 await run('tickCinema(17)');await shot('ruptura');
 await run('tickCinema(25)');await shot('pluma');
 await resize(390,844);await wait(180);await shot('mobile');await resize(1280,800);await wait(180);
 await run('tickCinema(28)');await shot('expansao');
 await run('tickCinema(75)');await shot('disco');
 assert.equal(await run("$('genesis-evolve').disabled"),false);
 await run("window.hitTime=state.time;$('genesis-evolve').onclick()");
 await run("tickCinema(200,()=>$('genesis-phase').textContent==='Chuva de magma')");await shot('chuva');
 await run("tickCinema(160,()=>$('genesis-phase').textContent==='Primeiros núcleos')");await run('tickCinema(16)');await shot('acrecao');
 await run("tickCinema(220,()=>$('genesis-phase').textContent==='Fusão de aglomerados')");await run('tickCinema(31)');await shot('fusao');
 const frozen=await run("(async()=>{await api('control',{paused:true});const date=state.time;await tickCinema(40);$('genesis-camera').click();const manual=$('genesis-camera').getAttribute('aria-pressed');$('genesis-camera').click();await api('control',{paused:false});return date===state.time&&manual==='false'})()");
 assert(frozen);
 await run("tickCinema(1200,()=>$('genesis-evolve').disabled&&state.paused)");await shot('luas');
 console.log('Final',await run("({paused:state.paused,moons:$('genesis-moons').textContent,contacts:state.bodies.find(b=>b.name==='Terra').lunar_contacts?.length})"));
 assert(await run("state.paused&&$('genesis-evolve').disabled"));
 if(source==='Lua')assert(await run("state.bodies.some(b=>b.impact_origin)&&$('genesis-moons').textContent==='1 / 1'"));
 await run("$('genesis-exit').click()");assert(await run("!genesis.active&&$('lab-dialog').open"));
 assert.deepEqual(errors,[]);
 await send('Page.navigate',{url:'about:blank'});ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
