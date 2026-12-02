import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {synthesizeVoice,wavFromPCM,isStaticVoice} from '../voice-service.mjs';
import {translateUiText} from '../public/i18n-dictionary.js';
import {newSession,replyTo} from '../assistant.mjs';
const mockWav=wavFromPCM(Buffer.alloc(2048).toString('base64'));
const originalFetch=globalThis.fetch;
const envNames=['GEMINI_API_KEY','GEMINI_TTS_MODEL','VOICE_QU_TTS_URL','VOICE_QU_GEMINI_EXPERIMENTAL','VOICE_ES_TTS_URL','VOICE_ES_MMS_FALLBACK'];
async function isolated(fn){const previous=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));try{for(const k of envNames)delete process.env[k];await fn();}finally{globalThis.fetch=originalFetch;for(const k of envNames){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}}}
test('V44: audios no neuronales no se devuelven cuando Gemini falla',async()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='test-fictitious';globalThis.fetch=async()=>new Response('{}',{status:503});
 const r=await synthesizeVoice({lang:'es',text:'Prueba V44 sin audio previamente almacenado'});assert.equal(r.error,'VOICE_TTS_UNAVAILABLE');assert.equal(r.audio,undefined);
}));
test('V44: pregunta estática solo usa Gemini o grabación neuronal verificada',async()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='test-fictitious';process.env.GEMINI_TTS_MODEL='mock-neural-v44';let calls=0;
 globalThis.fetch=async(url,options)=>{calls++;assert.match(String(url),/mock-neural-v44/);assert.match(JSON.parse(options.body).contents[0].parts[0].text,/Peruvian Spanish/);return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/wav',data:mockWav.toString('base64')}}]}}]});};
 const r=await synthesizeVoice({lang:'es',text:'¿Cuándo comenzó la molestia?'});assert.ok(['gemini','neural-static-es','validated-recording'].includes(r.source));assert.equal(r.lang,'es');if(r.source==='gemini')assert.equal(calls,1);
}));
test('V44: quechua usa solo motor dedicado y no español',async()=>isolated(async()=>{
 process.env.VOICE_QU_TTS_URL='http://localhost:8765/speak';globalThis.fetch=async(url,options)=>{assert.equal(url,process.env.VOICE_QU_TTS_URL);assert.equal(JSON.parse(options.body).lang,'qu');return new Response(mockWav);};
 const r=await synthesizeVoice({lang:'qu',text:'Yantay V44'});assert.ok(['quechua-dedicated','neural-static-qu'].includes(r.source));assert.equal(r.lang,'qu');
 delete process.env.VOICE_QU_TTS_URL;const no=await synthesizeVoice({lang:'qu',text:'Yantay V44'});assert.equal(no.error,'VOICE_TTS_QU_UNCONFIGURED');assert.equal(no.audio,undefined);
}));
test('V44: cambiar idioma no consume pregunta ni modifica región o respuestas',async()=>{
 const s=newSession('es','acompanante',undefined,{dni:'12345678',nombre:'PRUEBA'});
 const a=await replyTo({session:s.session,lang:'es',text:'Dolor de cabeza'});
 assert.equal(a.index,1);const b=await replyTo({session:s.session,lang:'qu',languageOnly:true});assert.equal(b.index,a.index);assert.deepEqual(b.slots,a.slots);assert.equal(b.region,a.region);assert.equal(b.lang,'qu');assert.equal(b.route,'idioma_actualizado');assert.match(b.reply,/Hayk/);
 const c=await replyTo({session:s.session,lang:'es',languageOnly:true});assert.equal(c.index,1);assert.deepEqual(c.slots,a.slots);assert.equal(c.lang,'es');
});
test('V44: todas las instrucciones fijas de navegación tienen traducción',()=>{
 const list=JSON.parse("[\"Registra las molestias mediante voz, texto o selección corporal. El profesional de salud revisa el caso.\",\"Ingrese datos del paciente que pasara Triaje\",\"Elige el idioma y las ayudas que necesites.\",\"Selecciona personal que atenderá.\",\"Ingresa el DNI usado al registrar tus triajes para consultar sus estados y respuestas.\",\"Bandeja de casos\",\"Revisión de diagnóstico\",\"Comenzar el pre-triaje\",\"Puedes tocar o escribir dónde sientes la molestia.\",\"Si tienes un golpe, herida, hinchazón o mancha en la piel, puedes tomarle una foto para que el personal de salud la vea. Puedes adjuntar hasta 3 fotos.\",\"Revisa únicamente los datos que confirmaste. La IA no emite un diagnóstico.\",\"Triaje registrado correctamente. En espera de respuesta del personal de salud.\",\"Pulsa «Iniciar» para comenzar la entrevista.\"]");
 for(const s of list){const qu=translateUiText(s,'qu');assert.notEqual(qu,s,s);assert.ok(qu.trim());assert.equal(isStaticVoice('es',s),true);assert.equal(isStaticVoice('qu',qu),true);}
});
test('V44 rápida: MMS gana aunque Gemini falle o tarde; cancela Gemini',async()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='test';process.env.VOICE_QU_TTS_URL='http://localhost:8765/speak';let aborted=false;
 globalThis.fetch=async(url,opt)=>{if(String(url)===process.env.VOICE_QU_TTS_URL){await new Promise(r=>setTimeout(r,40));return new Response(mockWav);}return new Promise((resolve,reject)=>{opt.signal.addEventListener('abort',()=>{aborted=true;reject(Error('aborted'));},{once:true});});};
 const start=performance.now();const r=await synthesizeVoice({lang:'es',text:'Prueba dinámica concurrente V44'});assert.equal(r.source,'spanish-mms');assert.ok(performance.now()-start<1000);assert.equal(aborted,true);
}));
test('V44 rápida: un fallo inmediato no impide que el otro motor gane',async()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='test';process.env.VOICE_QU_TTS_URL='http://localhost:8765/speak';globalThis.fetch=async(url)=>{if(String(url).startsWith('http://localhost'))return new Response('{}',{status:503});await new Promise(r=>setTimeout(r,30));return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/wav',data:mockWav.toString('base64')}}]}}]});};
 assert.equal((await synthesizeVoice({lang:'es',text:'Otro texto dinámico V44'})).source,'gemini');
}));
test('V44 rápida: límite absoluto aunque proveedor no responde',async()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='test';process.env.VOICE_TTS_DEADLINE_MS='1000';globalThis.fetch=()=>new Promise(()=>{});try{const start=performance.now();const r=await synthesizeVoice({lang:'es',text:'Prueba timeout V44'});assert.equal(r.error,'VOICE_TTS_TIMEOUT');assert.ok(performance.now()-start<1600);}finally{delete process.env.VOICE_TTS_DEADLINE_MS;}
}));
test('V44: cliente rechaza origen robótico y formulario conserva frase canónica',async()=>{
 const client=await readFile(new URL('../public/voice-client.js',import.meta.url),'utf8');const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');assert.match(client,/neural-static-es/);assert.match(client,/VOICE_NON_NEURAL/);assert.match(app,/readGuidedStep/);assert.match(app,/guidedQuestionText\(\),\$\('repeat'\)/);assert.match(app,/language'\)\.addEventListener\('change',\(\)=>/);
});
