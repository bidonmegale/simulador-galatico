const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),ctx);
const draw=ctx.window.OrbitaPlanetRenderer.prototype.drawInfrastructure;
let rects=[];const canvas={save(){},restore(){},fillStyle:'',fillRect(...v){assert(v.every(Number.isFinite));rects.push({v,color:this.fillStyle});}};
const body={kind:'planet',environment:{civilization:{space:{projects:{satellites:1,orbital:1}}}}};
draw.call({},canvas,body,0,0,100,{time:0,yaw:0,pitch:0});assert(rects.length>24);const first=JSON.stringify(rects);
rects=[];draw.call({},canvas,body,0,0,100,{time:5,yaw:.4,pitch:.2});assert.notEqual(JSON.stringify(rects),first);
rects=[];draw.call({},canvas,{kind:'star'},0,0,100,{spaceProjects:{dyson:1},time:0});assert(rects.length>60);assert(rects.some(r=>r.color==='#f4d487'));
rects=[];draw.call({},canvas,{kind:'planet'},0,0,100,{});assert.equal(rects.length,0);
console.log('Space visuals OK: finite satellite geometry, orbital motion, stellar collector panels and empty worlds.');
if(process.argv.includes('--preview')){
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="360" viewBox="0 0 1000 360"><rect width="1000" height="360" fill="#09131f"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="32" font-size="19">Projetos espaciais · símbolos orbitais em escala ilustrativa</text>';
 for(const [i,label,projects,kind] of [[0,'Rede de satélites',{satellites:1},'planet'],[1,'Usinas orbitais',{satellites:1,orbital:1},'planet'],[2,'Enxame de Dyson',{dyson:1,collectors:1},'star']]){
  const x=170+i*330,y=190;svg+=`<circle cx="${x}" cy="${y}" r="62" fill="${kind==='star'?'#ffda83':'#468dbb'}"/><text x="${x}" y="330" text-anchor="middle" font-size="15">${label}</text>`;
  rects=[];draw.call({},canvas,{kind},x,y,62,{spaceProjects:projects,time:2,yaw:.4,pitch:.2});for(const {v,color} of rects)svg+=`<rect x="${v[0]}" y="${v[1]}" width="${v[2]}" height="${v[3]}" fill="${color}"/>`;
 }
 fs.writeFileSync('previews/projetos-espaciais.svg',svg+'</g></svg>');
}
