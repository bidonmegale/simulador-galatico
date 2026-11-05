// Optional real-browser WebGL regression (Chrome --headless --dump-dom).
const fs=require('node:fs'),assert=require('node:assert/strict');
const [mode,file]=process.argv.slice(2);
if(mode==='check'){
 const html=fs.readFileSync(file,'utf8'),match=html.match(/<pre id="result">([^<]+)<\/pre>/);
 assert(match,'Browser did not report a result');assert.equal(match[1],'PASS: GPU stars, pixel output, Canvas hit parity, resize/DPR, local clearing, context recovery and layer visibility');
 console.log(match[1]);
}else if(mode==='prepare'){
 const renderer=fs.readFileSync('static/galaxy-renderer.js','utf8'),catalog=fs.readFileSync('static/star-catalog.js','utf8'),css=fs.readFileSync('static/style.css','utf8');
 const run=async()=>{
  const report=document.getElementById('result');
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  try{
   const R=window.OrbitaGalaxyRenderer,r=new R(),fallback=new R(),canvas=document.getElementById('universe'),g=canvas.getContext('2d');
   fallback.starLayer={available:false,draw:()=>false};
   const setSize=(w,h,dpr)=>{Object.defineProperty(window,'devicePixelRatio',{value:dpr,configurable:true});canvas.width=w*dpr;canvas.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0);};
   const pixels=()=>{const layer=r.starLayer,gl=layer.gl,data=new Uint8Array(layer.canvas.width*layer.canvas.height*4);gl.readPixels(0,0,layer.canvas.width,layer.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);assert(gl.getError()===gl.NO_ERROR,'WebGL error');let count=0;for(let i=3;i<data.length;i+=4)if(data[i])count++;return count;};
   for(const [w,h,dpr] of [[1440,900,1],[390,600,2]]){
    setSize(w,h,dpr);
    const gpu=r.draw(g,w,h,{days:30,now:100}),expected=fallback.draw(g,w,h,{days:30,now:100});
    assert(r.starLayer.available&&r.starLayer.direct,'Direct GPU layer unavailable');
    assert(r.starLayer.canvas.width===w*dpr&&r.starLayer.canvas.height===h*dpr,'DPR/resize');
    assert(pixels()>1000,'Missing rendered stars');
    assert(JSON.stringify(gpu.hits)===JSON.stringify(expected.hits),'GPU/Canvas selection mismatch');
    assert(JSON.stringify(gpu.sun)===JSON.stringify(expected.sun),'Projection mismatch');
   }
   assert(document.querySelectorAll('.galaxy-star-layer').length===1,'Duplicate layer');
   document.body.classList.remove('galaxy-mode');assert(getComputedStyle(r.starLayer.canvas).display==='none','Layer leaks into solar view');document.body.classList.add('galaxy-mode');
   r.focus('sun',35);r.camera.distance=35;r.draw(g,390,600,{days:30,now:116});assert(pixels()===0,'Stale structural stars in local view');
   const layer=r.starLayer,ext=layer.gl.getExtension('WEBGL_lose_context');assert(ext,'Missing context-loss extension');
   const lost=new Promise(resolve=>layer.canvas.addEventListener('webglcontextlost',resolve,{once:true}));report.textContent='WAITING_LOSS';ext.loseContext();await lost;
   assert(!layer.available,'Lost context still active');r.overview();r.camera.distance=42000;
   assert(r.draw(g,390,600,{days:30,now:132}).visibleCount>1000,'Canvas fallback after loss');
   const restored=new Promise(resolve=>layer.canvas.addEventListener('webglcontextrestored',resolve,{once:true}));report.textContent='WAITING_RESTORE';await new Promise(resolve=>setTimeout(resolve,100));ext.restoreContext();await restored;
   r.draw(g,390,600,{days:30,now:148});assert(layer.available&&pixels()>1000,'Context recovery');
   assert(document.querySelectorAll('.galaxy-star-layer').length===1,'Duplicate layer after recovery');
   report.textContent='PASS: GPU stars, pixel output, Canvas hit parity, resize/DPR, local clearing, context recovery and layer visibility';
  }catch(error){report.textContent='FAIL: '+error.message;}
 };
 fs.writeFileSync(file,`<!doctype html><html><head><style>${css}</style></head><body class="galaxy-mode"><canvas id="universe"></canvas><pre id="result">RUNNING</pre><script>${catalog}</script><script>${renderer}</script><script>(${run})();</script></body></html>`);
}else throw new Error('Usage: node tests/galaxy-gpu.cjs prepare|check file.html');
