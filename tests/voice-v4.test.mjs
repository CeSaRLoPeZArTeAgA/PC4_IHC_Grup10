import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {synthesizeVoice,voiceAssetKey,wavFromPCM} from '../voice-service.mjs';
import {liveOrRest} from '../public/voice-live.js';
import {createLiveRelay} from '../live-stt.mjs';

// PC4-VOZ-NATURAL-V44: las pruebas V4 se adaptan al contrato neuronal, conservando las de Live.
const neuralSample=wavFromPCM(Buffer.alloc(2048).toString('base64'));
const vars=['GEMINI_API_KEY','GEMINI_TTS_MODEL','VOICE_QU_TTS_URL','VOICE_ES_TTS_URL','VOICE_ES_MMS_FALLBACK'];
async function withTestVoice(fn){const old=Object.fromEntries(vars.map(k=>[k,process.env[k]]));const prev=globalThis.fetch;try{for(const k of vars)delete process.env[k];await fn();}finally{globalThis.fetch=prev;for(const k of vars){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}}
test('V44: frases fijas con Gemini simulado o caché neuronal de integridad verificada',()=>withTestVoice(async()=>{
 process.env.GEMINI_API_KEY='test';process.env.GEMINI_TTS_MODEL='mock-v44-v4';
 globalThis.fetch=async()=>Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/wav',data:neuralSample.toString('base64')}}]}}]});
 const base=new URL('../voice-assets/es-static/',import.meta.url),phrases=JSON.parse(await readFile(new URL('manifest.json',base),'utf8'));
 const dirs=[new URL('../voice-assets/neural-cache/es/',import.meta.url),base];
 assert.equal(phrases.length,30);
 for(const text of phrases){
  const r=await synthesizeVoice({lang:'es',text});assert.ok(['gemini','neural-static-es','validated-recording'].includes(r.source),text);assert.equal(r.lang,'es');
  const wav=Buffer.from(r.audio,'base64');assert.equal(wav.toString('ascii',0,4),'RIFF');assert.ok(wav.length>44);
  if(r.source==='neural-static-es'){
   const filename=voiceAssetKey('es',text)+'.wav',hash=createHash('sha256').update(wav).digest('hex');let verified=false;
   for(const dir of dirs){let meta,stored;try{meta=JSON.parse(await readFile(new URL('neural-generated.json',dir),'utf8'))[filename];stored=await readFile(new URL(filename,dir));}catch{continue;}
    if(meta?.model&&meta?.voice&&meta.sha256===hash&&stored.equals(wav)){verified=true;break;}
   }
   assert.ok(verified,'Sin metadatos y WAV coincidentes: '+filename);
  }
 }
}));
test('V44: ante 503 no se usa SAPI/eSpeak; se recurre a MMS español si está configurado',()=>withTestVoice(async()=>{
 process.env.GEMINI_API_KEY='test';process.env.VOICE_QU_TTS_URL='http://127.0.0.1:8765/speak';let mmsCalls=0;
 globalThis.fetch=async(url,opt)=>{if(String(url)===process.env.VOICE_QU_TTS_URL){mmsCalls++;assert.equal(JSON.parse(opt.body).lang,'es');return new Response(neuralSample);}return new Response('{}',{status:503});};
 const r=await synthesizeVoice({lang:'es',text:'Respuesta sintética de prueba dinámica.'});assert.equal(r.source,'spanish-mms');assert.equal(r.lang,'es');assert.equal(mmsCalls,1);delete process.env.VOICE_QU_TTS_URL;
 const no=await synthesizeVoice({lang:'es',text:'Respuesta sintética de prueba dinámica.'});assert.equal(no.error,'VOICE_TTS_UNAVAILABLE');assert.equal(no.audio,undefined);
}));
test('V4 Live lento se cancela y recupera una sola vez el mismo audio',async()=>{let cancelled=0,calls=0;const blob={};const start=performance.now();const result=await liveOrRest({finish:()=>new Promise(()=>{}),cancel:()=>cancelled++},blob,'qu',undefined,(b,l)=>{assert.equal(b,blob);assert.equal(l,'qu');calls++;return {text:'Uma',lang:l}});assert.equal(result.text,'Uma');assert.equal(cancelled,1);assert.equal(calls,1);assert.ok(performance.now()-start<1800);});
test('V4 no acepta un segmento definitivo antiguo como transcripción completa',async()=>{
 class Socket extends EventTarget{static instance;constructor(){super();Socket.instance=this;queueMicrotask(()=>this.dispatchEvent(new Event('open')))}send(s){if(JSON.parse(s).setup)queueMicrotask(()=>this.msg({setupComplete:{}}))}msg(m){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}))}close(){}}
 const relay=createLiveRelay({Socket,env:{VOICE_LIVE_ENABLED:'1',GEMINI_API_KEY:'test'},finishMs:150});try{const {body:{id}}=await relay.handle('start',{lang:'qu'});await relay.handle('chunk',{id,audio:Buffer.alloc(3200).toString('base64')});Socket.instance.msg({serverContent:{inputTranscription:{text:'Uma'}}});await new Promise(r=>setTimeout(r,20));assert.equal((await relay.handle('finish',{id})).status,503);}finally{relay.closeAll()}
});
test('V4 aviso de lectura no bloquea el formulario mediante modal',async()=>{const s=await readFile(new URL('../public/app.js',import.meta.url),'utf8');assert.match(s,/guidedVoiceNotice\('La lectura por voz no está disponible/);assert.doesNotMatch(s,/alert\('La lectura por voz no está disponible/);});
