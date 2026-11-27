// Prueba de persistencia aislada: NUNCA usa data/triagevoz.db.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tempDir=await fs.mkdtemp(path.join(os.tmpdir(),'triagevoz-smoke-'));
const tempDb=path.join(tempDir,'temporal.db');
const testDni='84629351';
let child;
let output='';
const sleep=t=>new Promise(r=>setTimeout(r,t));
function reservePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port))})})}
async function stop(){
 if(!child)return;
 const running=child;child=null;
 if(running.exitCode!==null)return;
 await new Promise(resolve=>{
  running.once('exit',resolve);
  running.kill('SIGTERM');
  setTimeout(()=>{if(running.exitCode===null)running.kill('SIGKILL')},3500).unref();
 });
}
async function start(port){
 // PC4-SMOKE-LEGACY-ISOLATION-V2: no importar data/runtime.json ni perfiles locales.
 const env={...process.env,HOST:'127.0.0.1',PORT:String(port),SQLITE_FILE:tempDb,SEED_DEMO_CASES:'0',
  PC4_LEGACY_CASES_FILE:path.join(tempDir,'sin-casos-previos.json'),
  PC4_LEGACY_PROFILES_FILE:path.join(tempDir,'sin-perfiles-previos.json')};
 delete env.RAILWAY_ENVIRONMENT;delete env.RAILWAY_SERVICE_ID;delete env.RAILWAY_VOLUME_MOUNT_PATH;
 delete env.STORAGE_FILE;delete env.PROFILES_FILE;
 output='';
 child=spawn(process.execPath,['server.mjs'],{cwd:project,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>{output+=b.toString()});
 child.stderr.on('data',b=>{output+=b.toString()});
 for(let n=0;n<80;n++){
  if(child.exitCode!==null)throw Error('El servidor terminó al iniciar: '+output);
  try{const r=await fetch(`http://127.0.0.1:${port}/healthz`,{signal:AbortSignal.timeout(500)});if(r.ok)return}catch{}
  await sleep(125);
 }
 throw Error('El servidor no respondió /healthz: '+output);
}
async function get(port,url){const r=await fetch(`http://127.0.0.1:${port}${url}`,{signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error(`${url} devolvió HTTP ${r.status}`);return await r.json()}
try{
 const port=await reservePort();
 await start(port);
 const health=await get(port,'/api/health');
 if(health.storage!=='sqlite'||health.cases!==0)throw Error('La BD temporal debe comenzar vacía: '+JSON.stringify(health));
 const home=await fetch(`http://127.0.0.1:${port}/`,{signal:AbortSignal.timeout(3000)});
 if(!home.ok||(await home.text()).indexOf('TriageVoz')<0)throw Error('El frontend no se cargó en /');
 const record={dni:testDni,nombre:'PRUEBA DE PERSISTENCIA',alias:'PRUEBA DE PERSISTENCIA',region:'Cabeza',answers:{motivo:'Síntomas ficticios de prueba',inicio:'Hoy',intensidad:'Leve',adicionales:'Ninguno'}};
 const save=await fetch(`http://127.0.0.1:${port}/api/cases`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(record),signal:AbortSignal.timeout(5000)});
 const created=await save.json();
 if(save.status!==201||!created.code)throw Error('No se guardó el caso: '+JSON.stringify(created));
 console.log('OK 1/4: frontend, API y SQLite temporal iniciaron');
 console.log('OK 2/4: se guardó un triaje ficticio:',created.code);
 await stop();
 await start(port);
 const after=await get(port,'/api/cases/by-dni?dni='+testDni);
 if(!Array.isArray(after)||after.length!==1||after[0].code!==created.code)throw Error('El registro no persistió tras reiniciar: '+JSON.stringify(after));
 const health2=await get(port,'/api/health');
 if(health2.cases!==1||health2.storage!=='sqlite')throw Error('El contador no persistió: '+JSON.stringify(health2));
 console.log('OK 3/4: el caso sigue en SQLite después de reiniciar el servidor');
 console.log('OK 4/4: contador persistente = 1');
 console.log('PRUEBA DE DESPLIEGUE LOCAL APROBADA. La BD real no se modificó.');
}catch(error){console.error('FALLÓ LA PRUEBA:',error.message);process.exitCode=1}
finally{await stop();await fs.rm(tempDir,{recursive:true,force:true,maxRetries:5,retryDelay:150})}
