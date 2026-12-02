import test from 'node:test';
import assert from 'node:assert/strict';
import {transcribeGemini} from '../gemini-api.mjs';
import {synthesizeVoice,voiceHttpStatus,isStaticVoice,wavFromPCM} from '../voice-service.mjs';
import {guidedSilenceMs,voiceErrorMessage} from '../public/voice-client.js';
import {translateUiText} from '../public/i18n-dictionary.js';
const opts={key:'test',audio:'AAAA',mime:'audio/wav',preferred:'gemini-3.5-transcribe',lang:'qu'};
const mock=(status,body)=>({status,ok:status===200,json:async()=>body});
test('V4 pausa guiada 650 ms y ritmo pausado 950 ms',()=>{assert.equal(guidedSilenceMs('normal'),650);assert.equal(guidedSilenceMs('pausado'),950)});
test('V2 principal directo, sin catálogo; 503 fallback y métricas',async()=>{const original=globalThis.fetch;const calls=[];try{globalThis.fetch=async(url,options)=>{assert.ok(url.endsWith('/interactions'));const body=JSON.parse(options.body);calls.push(body.model);return calls.length===1?mock(503,{}):mock(200,{output_text:'Umaymi nanawan'});};const r=await transcribeGemini(opts);assert.deepEqual(calls,['gemini-3.5-transcribe','gemini-3.8-flash']);assert.equal(r.text,'Umaymi nanawan');assert.equal(r.attempts[0].status,503);assert.ok(r.sttMs>=0);calls.length=0;globalThis.fetch=async(url,o)=>{calls.push(JSON.parse(o.body).model);return mock(200,{output_text:'Uma'});};await transcribeGemini(opts);assert.deepEqual(calls,['gemini-3.8-flash']);}finally{globalThis.fetch=original;}});
test('V2 inaudible no inventa ni cambia de proveedor',async()=>{const original=globalThis.fetch;let calls=0;try{globalThis.fetch=async()=>{calls++;return mock(200,{output_text:'INAUDIBLE'});};assert.equal((await transcribeGemini({...opts,preferred:'gemini-3.8-flash'})).error,'VOICE_INAUDIBLE');assert.equal(calls,1);}finally{globalThis.fetch=original;}});
test('V2 autenticación falla sin cascada',async()=>{const original=globalThis.fetch;let calls=0;try{globalThis.fetch=async()=>{calls++;return mock(403,{});};assert.equal((await transcribeGemini({...opts,preferred:'gemini-3.8-flash'})).error,'VOICE_STT_AUTH');assert.equal(calls,1);}finally{globalThis.fetch=original;}});
test('V2 caché de pregunta fija deduplica, excluye relatos y no mezcla idiomas',async()=>{
 const {mkdtemp,mkdir,copyFile,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {pathToFileURL}=await import('node:url');const {createHash}=await import('node:crypto');
 const dir=await mkdtemp(join(tmpdir(),'pc4-tts-test-'));const original=globalThis.fetch,old=process.env.VOICE_QU_TTS_URL;
 try{
  await mkdir(join(dir,'public'));for(const f of ['voice-service.mjs','gemini-api.mjs','public/i18n-dictionary.js'])await copyFile(new URL('../'+f,import.meta.url),join(dir,f));
  await writeFile(join(dir,'package.json'),JSON.stringify({type:'module'}));
  const api=await import(pathToFileURL(join(dir,'voice-service.mjs')).href);
  process.env.VOICE_QU_TTS_URL='http://127.0.0.1:8765/speak';let calls=0;
  const sample=wavFromPCM(Buffer.alloc(480).toString('base64'));
  globalThis.fetch=async()=>{calls++;return {ok:true,arrayBuffer:async()=>sample};};
  const text=translateUiText('¿Qué molestia sientes?','qu');assert.ok(api.isStaticVoice('qu',text));assert.equal(api.isStaticVoice('es',text),false);
  const body={lang:'qu',text};const results=await Promise.all([api.synthesizeVoice(body),api.synthesizeVoice(body)]);
  for(const r of results){assert.equal(r.source,'quechua-dedicated');assert.equal(r.lang,'qu');assert.equal(r.audio,sample.toString('base64'));}
  assert.equal(calls,1);assert.equal((await api.synthesizeVoice(body)).cacheHit,true);assert.equal(calls,1);
  const dynamic={lang:'qu',text:'Relato ficticio individual 42'};await api.synthesizeVoice(dynamic);await api.synthesizeVoice(dynamic);assert.equal(calls,3);
  // Caché persistente controlada: nuevo módulo para evitar la caché RAM anterior.
  const folder=join(dir,'voice-assets','neural-cache','qu');await mkdir(folder,{recursive:true});
  const name=api.voiceAssetKey('qu',text)+'.wav',sha256=createHash('sha256').update(sample).digest('hex');
  await writeFile(join(folder,name),sample);await writeFile(join(folder,'neural-generated.json'),JSON.stringify({[name]:{model:'fixture',voice:'fixture',sha256}}));
  const diskApi=await import(pathToFileURL(join(dir,'voice-service.mjs')).href+'?disk');const cached=await diskApi.synthesizeVoice(body);
  assert.equal(cached.source,'neural-static-qu');assert.equal(cached.lang,'qu');assert.equal(cached.audio,sample.toString('base64'));assert.equal(calls,3);
  // Alterar la huella debe rechazar el archivo y consultar el proveedor.
  await writeFile(join(folder,'neural-generated.json'),JSON.stringify({[name]:{model:'fixture',voice:'fixture',sha256:'0'.repeat(64)}}));
  const invalidApi=await import(pathToFileURL(join(dir,'voice-service.mjs')).href+'?invalid');assert.equal((await invalidApi.synthesizeVoice(body)).source,'quechua-dedicated');assert.equal(calls,4);
 }finally{globalThis.fetch=original;if(old===undefined)delete process.env.VOICE_QU_TTS_URL;else process.env.VOICE_QU_TTS_URL=old;await rm(dir,{recursive:true,force:true});}
});
test('V2 error HTTP y aviso de servicio distinto de audio inaudible',()=>{assert.equal(voiceHttpStatus({error:'VOICE_STT_UNAVAILABLE'}),503);assert.equal(voiceHttpStatus({error:'VOICE_INAUDIBLE'}),422);assert.equal(voiceHttpStatus({text:'Uma'}),200);const msg=voiceErrorMessage({status:503});assert.notEqual(msg,voiceErrorMessage({code:'VOICE_INAUDIBLE'}));assert.notEqual(translateUiText(msg,'qu'),msg);});
