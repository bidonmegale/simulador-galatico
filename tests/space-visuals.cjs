const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),ctx);
const draw=ctx.window.OrbitaPlanetRenderer.prototype.drawInfrastructure;
function recorder(){
 let parts=[],path='',stack=[];const finite=(...v)=>assert(v.every(Number.isFinite));
 const g={fillStyle:'#fff',strokeStyle:'#fff',lineWidth:1,
 save(){stack.push([this.fillStyle,this.strokeStyle,this.lineWidth]);parts.push('<g>');},restore(){[this.fillStyle,this.strokeStyle,this.lineWidth]=stack.pop();parts.push('</g>');},
 translate(x,y){finite(x,y);parts.push(`<g transform="translate(${x} ${y})">`);stack[stack.length-1].push('transform');},
 rotate(a){finite(a);parts.push(`<g transform="rotate(${a*180/Math.PI})">`);stack[stack.length-1].push('transform');},
 scale(x,y){finite(x,y);parts.push(`<g transform="scale(${x} ${y})">`);stack[stack.length-1].push('transform');},
 beginPath(){path='';},moveTo(x,y){finite(x,y);path+=`M${x} ${y} `;},lineTo(x,y){finite(x,y);path+=`L${x} ${y} `;},closePath(){path+='Z ';},
 ellipse(x,y,rx,ry,rotation,start,end){finite(x,y,rx,ry,rotation,start,end);for(let j=0;j<=48;j++){const a=start+(end-start)*j/48,px=x+rx*Math.cos(a)*Math.cos(rotation)-ry*Math.sin(a)*Math.sin(rotation),py=y+rx*Math.cos(a)*Math.sin(rotation)+ry*Math.sin(a)*Math.cos(rotation);if(j)this.lineTo(px,py);else this.moveTo(px,py);}},
 arc(x,y,r,a,b){this.ellipse(x,y,r,r,0,a,b);},
 fill(){parts.push(`<path d="${path}" fill="${this.fillStyle}"/>`);},stroke(){parts.push(`<path d="${path}" fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}" stroke-linejoin="round"/>`);},
 result(){assert.equal(stack.length,0);return parts.join('');}};
 g.restore=function(){const entry=stack.pop();parts.push('</g>'.repeat(1+entry.length-3));[this.fillStyle,this.strokeStyle,this.lineWidth]=entry;};return g;
}
function render(projects,options={},kind='planet',reducedMotion=false,x=0,y=0,r=100){const g=recorder();draw.call({reducedMotion},g,{kind},x,y,r,{spaceProjects:projects,time:0,now:0,...options});return g.result();}
const projects={satellites:1,orbital:1};
const first=render(projects),moving=render(projects,{now:5000});assert.notEqual(first,moving,'Animation must move even with unchanged simulation time.');
assert.equal(render(projects,{now:0,comparison:true}),render(projects,{now:5000,comparison:true}));
assert.equal(render(projects,{now:0},'planet',true),render(projects,{now:5000},'planet',true));
const silhouettes=['satellites','orbital','collectors','dyson'].map((id,i)=>render({[id]:1},{now:2000},i<2?'planet':'star'));assert.equal(new Set(silhouettes).size,4);
assert(render({dyson:1},{now:5000,yaw:.4,pitch:.2},'star').includes('#f5d78a'));
assert.equal(render({}),'');
const partialDyson=render({dyson:.2},{now:0},'star'),fullDyson=render({dyson:1},{now:0},'star');
assert(fullDyson.length>partialDyson.length*2,'Construction progressively adds band segments.');
assert.notEqual(fullDyson,render({dyson:1},{now:5000},'star'));
assert.equal(render({dyson:1},{now:0,comparison:true},'star'),render({dyson:1},{now:5000,comparison:true},'star'));

console.log('Space visuals OK: distinct geometries, finite paths, display-time motion while paused, frozen comparisons and reduced motion.');
if(process.argv.includes('--preview')){
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="470" viewBox="0 0 1400 470"><rect width="1400" height="470" fill="#09131f"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="35" font-size="21">Infraestrutura espacial · quatro arquiteturas orbitais</text><text x="30" y="60" font-size="12" fill="#9fb9ca">Geometria do jogo em escala ilustrativa · materiais iluminados, sem sombras</text>';
 for(const [i,id,label,kind] of [[0,'satellites','Rede de satélites','planet'],[1,'orbital','Usinas orbitais','planet'],[2,'collectors','Coletores estelares','star'],[3,'dyson','Enxame de Dyson','star']]){
  const x=175+i*350,y=255;svg+=`<circle cx="${x}" cy="${y}" r="65" fill="${kind==='star'?'#ffda83':'#468dbb'}"/><text x="${x}" y="445" text-anchor="middle" font-size="17">${label}</text>`;
  svg+=render({[id]:1},{now:2000,yaw:.2,pitch:.3},kind,false,x,y,65);
 }
 fs.writeFileSync('previews/projetos-espaciais.svg',svg+'</g></svg>');
}
