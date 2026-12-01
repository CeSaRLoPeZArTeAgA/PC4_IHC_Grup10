// PC4-FOTOS-V1: paso opcional de fotos de la molestia (golpe, herida) visible solo para el personal de salud.
import {loginDoctor,patient} from './pc4-auth-helper.mjs';
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createSqliteStore} from '../db/sqlite-store.mjs';

const runtimeTest=path.join(os.tmpdir(),'triagevoz-tests-fotos-'+crypto.randomUUID()+'.json');
process.env.STORAGE_FILE=runtimeTest;
const {handler}=await import('../server.mjs');
after(async()=>{await fs.rm(runtimeTest,{force:true})});

const ROOT=path.resolve(import.meta.dirname,'..');
const jpeg=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),crypto.randomBytes(64),Buffer.from([0xff,0xd9])]);
const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),crypto.randomBytes(32)]);
const dataUrl=(mime,buf)=>`data:${mime};base64,${buf.toString('base64')}`;
const baseCase={...patient,alias:'Persona ficticia',region:'Brazo izquierdo',answers:{motivo:'Golpe en el brazo',inicio:'Ayer',intensidad:'Moderada',adicionales:'Hinchazón'}};

async function withServer(run){
 const s=http.createServer(handler);await new Promise(ok=>s.listen(0,'127.0.0.1',ok));
 try{await run('http://127.0.0.1:'+s.address().port);}finally{await new Promise(ok=>s.close(ok))}
}
const postCase=(url,body)=>fetch(url+'/api/cases',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});

test('Fotos: el caso guarda hasta 3 fotos y solo el personal de salud puede verlas',async()=>withServer(async url=>{
 const r=await postCase(url,{...baseCase,images:[dataUrl('image/jpeg',jpeg),dataUrl('image/png',png)]});
 assert.equal(r.status,201);
 const created=await r.json();
 assert.equal(created.imageCount,2);
 assert.equal(created.images,undefined,'las fotos no se devuelven en el caso');
 const found=await(await fetch(url+'/api/cases/by-code?code='+created.code)).json();
 assert.equal(found.imageCount,2);
 const anon=await fetch(url+'/api/cases/image?code='+created.code+'&n=0');
 assert.equal(anon.status,401,'sin sesión médica no se ven las fotos');
 const cookie=await loginDoctor(url);
 const first=await fetch(url+'/api/cases/image?code='+created.code+'&n=0',{headers:{cookie}});
 assert.equal(first.status,200);
 assert.equal(first.headers.get('content-type'),'image/jpeg');
 assert.match(first.headers.get('cache-control'),/no-store/);
 assert.ok(Buffer.from(await first.arrayBuffer()).equals(jpeg));
 const second=await fetch(url+'/api/cases/image?code='+created.code+'&n=1',{headers:{cookie}});
 assert.equal(second.headers.get('content-type'),'image/png');
 assert.equal((await fetch(url+'/api/cases/image?code='+created.code+'&n=2',{headers:{cookie}})).status,404);
 assert.equal((await fetch(url+'/api/cases/image?code='+created.code+'&n=abc',{headers:{cookie}})).status,404);
}));

test('Fotos: el paso es opcional y se rechazan archivos inválidos o en exceso',async()=>withServer(async url=>{
 const none=await postCase(url,baseCase);
 assert.equal(none.status,201);
 assert.equal((await none.json()).imageCount,0);
 const tooMany=await postCase(url,{...baseCase,images:Array(4).fill(dataUrl('image/jpeg',jpeg))});
 assert.equal(tooMany.status,422);
 assert.match((await tooMany.json()).error,/máximo 3/);
 const fake=await postCase(url,{...baseCase,images:[dataUrl('image/jpeg',Buffer.from('<script>alert(1)</script>'))]});
 assert.equal(fake.status,422,'contenido que no es imagen');
 const svg=await postCase(url,{...baseCase,images:['data:image/svg+xml;base64,'+Buffer.from('<svg/>').toString('base64')]});
 assert.equal(svg.status,422,'SVG no permitido');
 const big=await postCase(url,{...baseCase,images:[dataUrl('image/jpeg',Buffer.concat([jpeg,Buffer.alloc(1600000)]))]});
 assert.equal(big.status,422);
 const notList=await postCase(url,{...baseCase,images:'foto'});
 assert.equal(notList.status,422);
}));

test('Fotos: SQLite guarda las fotos en una tabla aparte vinculada al caso',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'triagevoz-fotos-'));
 const opts={dbFile:path.join(dir,'t.db'),legacyCasesFile:path.join(dir,'no.json'),legacyProfilesFile:path.join(dir,'no2.json')};
 try{
  let db=await createSqliteStore(opts);
  db.saveCases([{id:'f-1',code:'FOTO01',...baseCase,summary:'',priority:'',status:'enviado',createdAt:new Date().toISOString(),replies:[]}]);
  db.saveCaseImages('FOTO01',[{mime:'image/jpeg',data:jpeg}]);
  assert.equal(db.countCaseImages('FOTO01'),1);
  assert.equal(db.countCaseImages('OTRO'),0);
  db.close();
  db=await createSqliteStore(opts);
  const img=db.getCaseImage('FOTO01',0);
  assert.equal(img.mime,'image/jpeg');
  assert.ok(img.data.equals(jpeg),'la foto persiste tras reiniciar');
  assert.equal(db.getCaseImage('FOTO01',1),null);
  assert.throws(()=>db.saveCaseImages('NOEXISTE',[{mime:'image/jpeg',data:jpeg}]),'no se adjuntan fotos a casos inexistentes');
  db.close();
 }finally{await fs.rm(dir,{recursive:true,force:true})}
});

test('Fotos: interfaz con paso opcional de 5 pasos y galería médica',async()=>{
 const html=await fs.readFile(path.join(ROOT,'public/index.html'),'utf8');
 const app=await fs.readFile(path.join(ROOT,'public/app.js'),'utf8');
 for(const id of ['p2','photoCamera','photoGallery','photoCameraInput','photoGalleryInput','photoList','photoNext','caseImagesSection','caseImages'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(html,/capture="environment"/);
 assert.match(html,/Fotos de la molestia \(opcional\)/);
 assert.match(app,/de 5'/);
 assert.match(app,/jsonPost\('\/api\/llm',\{\.\.\.session,images:undefined/,'las fotos no se envían al resumen de IA');
 assert.match(app,/\/api\/cases\/image\?code=/);
 // PC4-CAMARA-EN-VIVO-V1: en laptop "Tomar foto" usa la cámara en vivo (capture solo funciona en celulares).
 for(const id of ['photoCameraPanel','photoVideo','photoShoot','photoSwitch','photoCameraClose'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(html,/<video id="photoVideo"[^>]*playsinline/);
 assert.match(app,/navigator\.mediaDevices\.getUserMedia\(\{video:/);
 assert.match(app,/if\(n!==2\)photoCameraStop\(\)/,'la cámara se apaga al salir del paso');
 assert.match(app,/NotAllowedError/,'mensaje claro si se niega el permiso');
 const nav=await fs.readFile(path.join(ROOT,'public/navigation.js'),'utf8');
 assert.match(nav,/Fotos adjuntas/);
});

test('Fotos por voz: el asistente envía las fotos al confirmar y las valida antes de avanzar',async()=>withServer(async url=>{
 delete process.env.GROQ_API_KEY;delete process.env.GEMINI_API_KEY;
 const post=(route,body)=>fetch(url+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 let r=await(await post('/api/assistant/start',{lang:'qu',patient:{dni:'87654321',nombre:'Paciente Voz Fotos'}})).json();
 const session=r.session;
 for(const text of ['Umay nanawan','Qayna punchaw','Chawpi','Mana'])r=await(await post('/api/assistant/reply',{session,text,lang:'qu',region:'Cabeza'})).json();
 assert.equal(r.index,4);
 const bad=await post('/api/assistant/reply',{session,text:'Ari',lang:'qu',region:'Cabeza',images:[dataUrl('image/jpeg',Buffer.from('no es imagen'))]});
 assert.equal(bad.status,422,'foto inválida se rechaza');
 const ok=await(await post('/api/assistant/reply',{session,text:'Ari',lang:'qu',region:'Cabeza',images:[dataUrl('image/jpeg',jpeg)]})).json();
 assert.equal(ok.route,'confirmacion','la foto inválida no consumió la confirmación');
 assert.match(ok.caseCode,/^SALA-/);
 assert.equal(ok.imageCount,1);
 const code=ok.caseCode.replace('SALA-','');
 assert.equal((await(await fetch(url+'/api/cases/by-code?code='+code)).json()).imageCount,1);
 const cookie=await loginDoctor(url);
 const img=await fetch(url+'/api/cases/image?code='+code+'&n=0',{headers:{cookie}});
 assert.equal(img.status,200);
 assert.ok(Buffer.from(await img.arrayBuffer()).equals(jpeg));
 const vui=await fs.readFile(path.join(ROOT,'public/vui.js'),'utf8');
 assert.match(vui,/window\.triagePhotos\?\.mount/,'la voz reutiliza el componente de fotos');
 assert.match(vui,/lastIndex>=4\?\{images:/,'las fotos se envían solo en la etapa de confirmación');
}));
