/* Schematic globe, actual drawDebris particle geometry; no lighting/shadows. */
const fs=require('node:fs'),vm=require('node:vm');
const env={window:{}};vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer,parts=[];
const ctx={moveTo(x,y){this.path=`M ${x} ${y}`;},lineTo(x,y){this.path+=` L ${x} ${y}`;},closePath(){this.path+=' Z';},save(){},restore(){},beginPath(){this.path=null;},arc(x,y,r){this.point=[x,y,r];},fill(){if(this.path){parts.push(`<path d="${this.path}" fill="${this.fillStyle}"/>`);return;}const [x,y,r]=this.point;parts.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${this.fillStyle}" opacity="${this.globalAlpha}"/>`);}};
const disk=[];for(let i=0;i<24;i++)disk.push({born:0,settle:5,condense:30*365.25*(Math.floor(i/8)||1),group:Math.floor(i/8),a:[2.1,3.8,5.6][Math.floor(i/8)],period:2,mean:2*Math.PI*(i%8)/8,u:[1,0,0],v:[0,1,0]});
parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="400" viewBox="0 0 1080 400"><rect width="1080" height="400" fill="#080e19"/><g font-family="sans-serif" fill="#eef4ff"><text x="24" y="32" font-size="23">Colisão gigante · nuvem, disco e acreção</text><text x="24" y="58" font-size="13">Esquema ilustrativo · partículas do renderizador · mundos integralmente iluminados, sem sombras</text>');
for(let i=0;i<3;i++){
 const x=180+i*360,y=220,body={impact_disk:i===2?disk.filter(d=>d.group===0):disk},options={time:[.025,15*365.25,70*365.25][i],yaw:.35,pitch:.55};
 R.prototype.drawDebris.call({},ctx,body,x,y,25,options,false);
 parts.push(`<circle cx="${x}" cy="${y}" r="25" fill="#568fd5"/><path d="M ${x-18} ${y-14} l 15 -6 7 9 -10 14 -12 -4 Z" fill="#83b981"/><circle cx="${x+16}" cy="${y-3}" r="6" fill="#efb68b"/>`);
 R.prototype.drawDebris.call({},ctx,body,x,y,25,options,true);
 if(i===2)parts.push(`<circle cx="${x+80}" cy="${y-50}" r="8" fill="#d7c5b1"/><circle cx="${x-120}" cy="${y+40}" r="7" fill="#d7c5b1"/>`);
 parts.push(`<text x="${x-140}" y="360" font-size="16">${['01 · Nuvem quente de detritos','02 · Núcleos em crescimento · 15 anos','03 · Anel persistente e novas luas'][i]}</text>`);
}
parts.push('</g></svg>');fs.writeFileSync('previews/colisao-acrecao.svg',parts.join(''));
