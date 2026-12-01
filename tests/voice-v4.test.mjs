import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {synthesizeVoice,localSpanishTTS} from '../voice-service.mjs';
import {liveOrRest} from '../public/voice-live.js';
import {createLiveRelay} from '../live-stt.mjs';

test('V4 las frases fijas en español se reproducen sin conexión a Gemini',async()=>{
 const previous=globalThis.fetch;globalThis.fetch=async()=>{assert.fail('Una frase fija no debe consultar servicios externos')};
 try{const phrases=JSON.parse(await readFile(new URL('../voice-assets/es-static/manifest.json',import.meta.url),'utf8'));
 assert.equal(phrases.length,30);for(const text of phrases){const r=await synthesizeVoice({lang:'es',text});assert.equal(r.source,'static-es-tts',text);const wav=Buffer.from(r.audio,'base64');assert.equal(wav.toString('ascii',0,4),'RIFF');assert.ok(wav.length>1000);assert.ok(wav.subarray(44).some(x=>x!==0));}}
 finally{globalThis.fetch=previous;}
});
const espeakAvailable=process.platform!=='win32'&&['espeak-ng','espeak'].some(exe=>spawnSync(exe,['--version']).status===0);
test('V4 respaldo TTS dinámico español local produce WAV ante 503',{skip:!espeakAvailable&&process.platform!=='win32'},async(t)=>{
 const prev=globalThis.fetch,old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';globalThis.fetch=async()=>({ok:false,status:503});
 try{if(process.platform==='win32'){try{await localSpanishTTS('Prueba local de voz.')}catch{t.skip('Voz SAPI española no instalada; las frases estáticas siguen cubiertas');return;}}
 const r=await synthesizeVoice({lang:'es',text:'Respuesta sintética de prueba dinámica.'});assert.equal(r.source,'local-es-tts');assert.equal(Buffer.from(r.audio,'base64').toString('ascii',0,4),'RIFF');}finally{globalThis.fetch=prev;if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old;}
});
test('V4 Live lento se cancela y recupera una sola vez el mismo audio',async()=>{let cancelled=0,calls=0;const blob={};const start=performance.now();const result=await liveOrRest({finish:()=>new Promise(()=>{}),cancel:()=>cancelled++},blob,'qu',undefined,(b,l)=>{assert.equal(b,blob);assert.equal(l,'qu');calls++;return {text:'Uma',lang:l}});assert.equal(result.text,'Uma');assert.equal(cancelled,1);assert.equal(calls,1);assert.ok(performance.now()-start<1800);});
test('V4 no acepta un segmento definitivo antiguo como transcripción completa',async()=>{
 class Socket extends EventTarget{static instance;constructor(){super();Socket.instance=this;queueMicrotask(()=>this.dispatchEvent(new Event('open')))}send(s){if(JSON.parse(s).setup)queueMicrotask(()=>this.msg({setupComplete:{}}))}msg(m){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}))}close(){}}
 const relay=createLiveRelay({Socket,env:{VOICE_LIVE_ENABLED:'1',GEMINI_API_KEY:'test'},finishMs:150});try{const {body:{id}}=await relay.handle('start',{lang:'qu'});await relay.handle('chunk',{id,audio:Buffer.alloc(3200).toString('base64')});Socket.instance.msg({serverContent:{inputTranscription:{text:'Uma'}}});await new Promise(r=>setTimeout(r,20));assert.equal((await relay.handle('finish',{id})).status,503);}finally{relay.closeAll()}
});
test('V4 aviso de lectura no bloquea el formulario mediante modal',async()=>{const s=await readFile(new URL('../public/app.js',import.meta.url),'utf8');assert.match(s,/guidedVoiceNotice\('La lectura por voz no está disponible/);assert.doesNotMatch(s,/alert\('La lectura por voz no está disponible/);});
