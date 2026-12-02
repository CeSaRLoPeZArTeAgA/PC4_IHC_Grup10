import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {translateUiText,QUECHUA} from './public/i18n-dictionary.js';
import {transcribeGemini} from './gemini-api.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const BASE='https://generativelanguage.googleapis.com/v1beta';
const supported=new Set(['audio/webm','audio/ogg','audio/mp4','audio/wav','audio/x-wav','audio/mpeg','audio/mp3','audio/flac','audio/aac','audio/x-m4a']);
const error=(code)=>({error:code});
export function parseAudio(body){
 const lang=body.lang==='qu'?'qu':body.lang==='es'?'es':null;
 const mime=String(body.mime||'').toLowerCase().split(';')[0].trim(),audio=String(body.audio||'');
 if(!lang||!supported.has(mime)||audio.length<100||audio.length>6000000||audio.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(audio))throw Error('VOICE_INVALID_AUDIO');
 return {lang,mime,buffer:Buffer.from(audio,'base64')};
}
// FFmpeg normaliza todos los formatos del navegador, incluyendo MP4 de Safari.
export function normalizeAudio(buffer,{ffmpeg=process.env.FFMPEG_PATH||'ffmpeg'}={}){return new Promise((resolve,reject)=>{
 const child=spawn(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','pipe','-i','pipe:0','-vn','-t','46','-ac','1','-ar','16000','-c:a','pcm_s16le','-f','wav','pipe:1'],{windowsHide:true,stdio:['pipe','pipe','ignore']});
 const chunks=[];let size=0,settled=false;const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(timer);err?reject(err):resolve(result);};
 const timer=setTimeout(()=>{child.kill();finish(Error('VOICE_AUDIO_TIMEOUT'));},12000);
 child.on('error',()=>finish(Error('VOICE_FFMPEG_UNAVAILABLE')));child.stdout.on('data',chunk=>{size+=chunk.length;if(size>1600000){child.kill();finish(Error('VOICE_AUDIO_TOO_LONG'));}else chunks.push(chunk);});
 child.on('close',code=>{if(code!==0||size<1000)return finish(Error('VOICE_INVALID_AUDIO'));const wav=Buffer.concat(chunks); // pipe WAV has unknown header lengths; repair actual RIFF/data lengths.
  wav.writeUInt32LE(wav.length-8,4);for(let off=12;off+8<=wav.length;){const n=wav.readUInt32LE(off+4);if(wav.toString('ascii',off,off+4)==='data'){wav.writeUInt32LE(wav.length-off-8,off+4);break;}off+=8+n+(n%2);}finish(null,wav);});
 child.stdin.on('error',()=>{});child.stdin.end(buffer);
});}
export async function transcribeAudio(body){
 try{const started=performance.now();const {lang,buffer}=parseAudio(body);const wav=await normalizeAudio(buffer);const normalizeMs=Math.round(performance.now()-started);const key=process.env.GEMINI_API_KEY;
 if(key){const result=await transcribeGemini({key,audio:wav.toString('base64'),mime:'audio/wav',lang,preferred:process.env.GEMINI_AUDIO_MODEL||process.env.GEMINI_MODEL});if(result.text||lang==='qu'||result.error==='VOICE_INAUDIBLE')return {...result,normalizeMs,totalMs:Math.round(performance.now()-started)};}
 if(lang==='qu'||!process.env.GROQ_API_KEY)return error('VOICE_STT_UNAVAILABLE');
 const form=new FormData();form.set('model',process.env.GROQ_STT_MODEL||'whisper-large-v3-turbo');form.set('language','es');form.set('file',new Blob([wav],{type:'audio/wav'}),'voz.wav');
 const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{authorization:'Bearer '+process.env.GROQ_API_KEY},body:form,signal:AbortSignal.timeout(30000)});
 if(!r.ok)return error('VOICE_STT_UNAVAILABLE');const j=await r.json(),text=String(j.text||'').trim().slice(0,1500);return text?{text,lang,model:'groq'}:error('VOICE_INAUDIBLE');
 }catch(e){return error(String(e.message).startsWith('VOICE_')?e.message:'VOICE_STT_UNAVAILABLE');}
}
export function wavFromPCM(pcm,rate=24000){const raw=Buffer.from(pcm,'base64');if(!raw.length||raw.length%2!==0||raw.length>12000000)throw Error('VOICE_INVALID_TTS');const out=Buffer.alloc(raw.length+44);out.write('RIFF',0);out.writeUInt32LE(raw.length+36,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(raw.length,40);raw.copy(out,44);return out;}
export function voiceAssetKey(lang,text){return createHash('sha256').update(lang+'\n'+text).digest('hex');}
// Local Spanish TTS fallback: eSpeak on Linux/Railway; Windows System.Speech if an es voice is installed.
// Text is passed through stdin (never interpolated into a shell command).
export function localSpanishTTS(text){return new Promise((resolve,reject)=>{
 const windows=process.platform==='win32';
 const ps=`$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $v=$s.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'es'} | Select-Object -First 1; if(!$v){exit 2}; $s.SelectVoice($v.VoiceInfo.Name); [Console]::InputEncoding=[System.Text.Encoding]::UTF8; $t=[Console]::In.ReadToEnd(); $m=New-Object System.IO.MemoryStream; $s.SetOutputToWaveStream($m); $s.Speak($t); $s.Dispose(); $a=$m.ToArray(); $o=[Console]::OpenStandardOutput(); $o.Write($a,0,$a.Length); $o.Flush();`;
 const exe=windows?'powershell.exe':existsSync('/usr/bin/espeak-ng')?'espeak-ng':existsSync('/usr/bin/espeak')?'espeak':'espeak-ng';const args=windows?['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')]:['-v','es-la','-s','150','--stdout','--stdin'];
 const child=spawn(exe,args,{windowsHide:true,stdio:['pipe','pipe','ignore']});let size=0,done=false;const chunks=[];
 const finish=(e,w)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(w)};const timer=setTimeout(()=>{child.kill();finish(Error('VOICE_LOCAL_TTS_TIMEOUT'))},8000);
 child.on('error',()=>finish(Error('VOICE_LOCAL_TTS_UNAVAILABLE')));child.stdin.on('error',()=>{});child.stdout.on('data',b=>{size+=b.length;if(size>12000000){child.kill();finish(Error('VOICE_INVALID_TTS'))}else chunks.push(b)});
 child.on('close',code=>{const wav=Buffer.concat(chunks);if(code!==0||wav.length<=44||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')return finish(Error('VOICE_LOCAL_TTS_UNAVAILABLE'));wav.writeUInt32LE(wav.length-8,4);for(let off=12;off+8<=wav.length;){const n=wav.readUInt32LE(off+4);if(wav.toString('ascii',off,off+4)==='data'){wav.writeUInt32LE(wav.length-off-8,off+4);break;}off+=8+n+(n%2);}finish(null,wav)});child.stdin.end(text,'utf8');
});}

const TTS_MARK='PC4-VOZ-NATURAL-V44';
function validWav(b){return b.length>44&&b.length<12000000&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE';}
const wavResult=(lang,b,source)=>({lang,mime:'audio/wav',audio:b.toString('base64'),source,experimental:lang==='qu'});
async function readNeuralAsset(lang,text){
 const filename=voiceAssetKey(lang,text)+'.wav';
 for(const dir of [path.join(root,'voice-assets','neural-cache',lang),...(lang==='es'?[path.join(root,'voice-assets','es-static')]:[])]){
  try{const meta=JSON.parse(await readFile(path.join(dir,'neural-generated.json'),'utf8'))[filename];if(!meta?.model||!meta?.voice)continue;const b=await readFile(path.join(dir,filename));if(validWav(b)&&meta.sha256===createHash('sha256').update(b).digest('hex'))return wavResult(lang,b,lang==='es'?'neural-static-es':'neural-static-qu');}catch{}
 }
 try{const b=await readFile(path.join(root,'voice-assets',lang,filename));if(validWav(b))return wavResult(lang,b,'validated-recording');}catch{}
 return null;
}
async function mmsVoice(lang,text,signal){
 const url=lang==='qu'?process.env.VOICE_QU_TTS_URL:(process.env.VOICE_ES_TTS_URL||process.env.VOICE_QU_TTS_URL);
 if(!url)throw Error('MMS no configurado');
 const token=lang==='es'?(process.env.VOICE_ES_TTS_TOKEN||process.env.VOICE_QU_TTS_TOKEN):process.env.VOICE_QU_TTS_TOKEN;
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify({lang,text}),signal});
 if(!r.ok)throw Error('MMS HTTP '+r.status);const b=Buffer.from(await r.arrayBuffer());if(!validWav(b))throw Error('WAV inválido');return wavResult(lang,b,lang==='es'?'spanish-mms':'quechua-dedicated');
}
async function geminiVoice(lang,text,signal){
 const model=process.env.GEMINI_TTS_MODEL||'gemini-2.5-flash-preview-tts';
 const prompt='Read ONLY the text between delimiters verbatim, without translating, additions or commentary. Use a warm, clear, natural conversational voice, moderate pace and natural question intonation. Language: '+(lang==='es'?'Peruvian Spanish':'Southern Quechua (Cusco, quz), not Spanish')+'. Text:\n<<<'+text+'>>>';
 const r=await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:process.env.GEMINI_TTS_VOICE||'Kore'}}}}}),signal});
 if(!r.ok){console.warn('[voice:tts]',{lang,model,status:r.status});throw Error('Gemini HTTP '+r.status);}
 const j=await r.json(),a=j.candidates?.[0]?.content?.parts?.map(p=>p.inlineData||p.inline_data).find(Boolean);if(!a?.data)throw Error('Sin audio');
 const mime=a.mimeType||a.mime_type||'';let b;if(mime==='audio/wav')b=Buffer.from(a.data,'base64');else if(/^audio\/(?:L16|pcm)/i.test(mime)){const rate=Number(mime.match(/rate=(\d+)/i)?.[1]||24000);if(![16000,24000,48000].includes(rate))throw Error('Frecuencia inválida');b=wavFromPCM(a.data,rate);}else throw Error('Formato inválido');if(!validWav(b))throw Error('WAV inválido');return wavResult(lang,b,'gemini');
}
// Promise.any ignora fallos tempranos. El límite absoluto incluye la descarga del WAV.
async function raceNeural(tasks,budget){
 const controller=new AbortController();let timer;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('VOICE_TTS_TIMEOUT'));},budget);});
 try{return await Promise.race([Promise.any(tasks.map(task=>Promise.resolve().then(()=>task(controller.signal)))),deadline]);}catch(e){return error(e.message==='VOICE_TTS_TIMEOUT'||controller.signal.aborted?'VOICE_TTS_TIMEOUT':'VOICE_TTS_UNAVAILABLE');}finally{clearTimeout(timer);controller.abort();}
}
export function staticVoiceTexts(lang){return [...(staticVoice[lang]||[])];}
async function synthesizeWithFallback(body,{offline=false,preferred}={}){
 const lang=body.lang,text=String(body.text||'').trim();if(!['es','qu'].includes(lang)||!text||text.length>1500)return error('VOICE_INVALID_TEXT');
 const asset=await readNeuralAsset(lang,text);if(asset)return asset;
 const tasks=[];const hasMms=lang==='qu'?!!process.env.VOICE_QU_TTS_URL:!!(process.env.VOICE_ES_TTS_URL||process.env.VOICE_QU_TTS_URL)&&process.env.VOICE_ES_MMS_FALLBACK!=='0';
 const hasGemini=!!process.env.GEMINI_API_KEY&&(lang==='es'||(!hasMms&&process.env.VOICE_QU_GEMINI_EXPERIMENTAL==='1'));
 const budget=offline?60000:Math.min(8000,Math.max(1000,Number(process.env.VOICE_TTS_DEADLINE_MS)||8000));
 if(hasGemini&&preferred!=='mms')tasks.push(signal=>geminiVoice(lang,text,AbortSignal.any([signal,AbortSignal.timeout(offline?45000:Math.min(5000,budget))])));
 if(hasMms&&preferred!=='gemini')tasks.push(signal=>mmsVoice(lang,text,signal));
 if(!tasks.length)return error(lang==='qu'?'VOICE_TTS_QU_UNCONFIGURED':'VOICE_TTS_UNAVAILABLE');
 return raceNeural(tasks,budget);
}
// Precarga administrativa: sólo textos estáticos, sin ampliar los límites de la API interactiva.
export async function prepareStaticVoice(lang,text,preferred){if(!isStaticVoice(lang,text))return error('VOICE_INVALID_TEXT');return synthesizeWithFallback({lang,text},{offline:true,preferred});}

// Only static UI phrases: no names, clinical responses, codes or patient-specific data.
const fixedSpanish=['Puedes tocar o escribir dónde sientes la molestia.','¿Qué molestia sientes?','¿Cuándo comenzó la molestia?','¿Qué intensidad tiene la molestia?','¿Notas alguna otra molestia?','Cuéntanos qué sientes, con tus propias palabras.','¿Hace cuánto tiempo empezó?','¿Es leve, moderada o muy fuerte? Es una percepción personal.','¿Hay algo más que quieras contar? Si no, escribe "no".'];
fixedSpanish.push(...["Registra las molestias mediante voz, texto o selección corporal. El profesional de salud revisa el caso.","Ingrese datos del paciente que pasara Triaje","Elige el idioma y las ayudas que necesites.","Selecciona personal que atenderá.","Ingresa el DNI usado al registrar tus triajes para consultar sus estados y respuestas.","Bandeja de casos","Revisión de diagnóstico","Comenzar el pre-triaje","Puedes tocar o escribir dónde sientes la molestia.","Si tienes un golpe, herida, hinchazón o mancha en la piel, puedes tomarle una foto para que el personal de salud la vea. Puedes adjuntar hasta 3 fotos.","Revisa únicamente los datos que confirmaste. La IA no emite un diagnóstico.","Triaje registrado correctamente. En espera de respuesta del personal de salud.","Pulsa «Iniciar» para comenzar la entrevista."]);
fixedSpanish.push(...["Mostrando vista frontal del cuerpo","Mostrando vista posterior, espalda","Hemos notado varias correcciones. Puedes activar ayudas de lectura o letra más grande.","Lectura por voz activada.","Foto capturada.","Foto añadida.","2 fotos añadidas.","3 fotos añadidas.","Ya está disponible el resumen del relato ficticio."]);
const staticVoice={es:new Set(fixedSpanish),qu:new Set([...fixedSpanish.map(t=>translateUiText(t,'qu')).filter(t=>!fixedSpanish.includes(t)), 'Allin p’unchay. TriageVoz Rural kani. ¿Imaynanmi nanasunki?','¿Imaynanmi nanasunki?','¿Hayk’aqmantataq chay nanay qallarin?','¿Pisi, chawpi icha sinchitachu nanasunki?','¿Huk nanaykunapas kachkanchu?'])};
for(const z of ["Cabeza","Tórax","Abdomen","Espalda alta","Espalda baja (lumbar)","Nuca","Glúteos","Brazo izquierdo","Brazo derecho","Pierna izquierda","Pierna derecha","Otra zona"]){staticVoice.es.add('Seleccionaste '+z);staticVoice.qu.add('Akllarqanki: '+(QUECHUA[z]||'kurpu kiti'));}
const voiceCache=new Map(), pendingVoice=new Map();let cacheBytes=0;
export function isStaticVoice(lang,text){return staticVoice[lang]?.has(text)===true;}
export async function synthesizeVoice(body){
 const text=String(body.text||'').trim(),lang=body.lang;
 if(!isStaticVoice(lang,text))return synthesizeWithFallback(body);
 const key=JSON.stringify([lang,text,process.env.VOICE_QU_TTS_URL,process.env.VOICE_QU_GEMINI_EXPERIMENTAL,process.env.GEMINI_TTS_MODEL,process.env.GEMINI_TTS_VOICE,process.env.VOICE_ES_TTS_URL,process.env.VOICE_ES_MMS_FALLBACK]);
 const old=voiceCache.get(key);if(old){voiceCache.delete(key);voiceCache.set(key,old);return {...old,cacheHit:true};}
 if(pendingVoice.has(key))return pendingVoice.get(key);
 const job=(async()=>{const result=await synthesizeWithFallback(body);if(result.audio&&result.audio.length<=2000000){voiceCache.set(key,result);cacheBytes+=result.audio.length;while(voiceCache.size>128||cacheBytes>32000000){const k=voiceCache.keys().next().value;cacheBytes-=voiceCache.get(k).audio.length;voiceCache.delete(k);}}return {...result,cacheHit:false};})();
 pendingVoice.set(key,job);try{return await job;}finally{pendingVoice.delete(key);}
}
export function voiceHttpStatus(result){if(!result.error)return 200;if(result.error==='VOICE_INVALID_AUDIO'||result.error==='VOICE_INVALID_TEXT')return 400;if(result.error==='VOICE_INAUDIBLE')return 422;if(result.error==='VOICE_STT_AUTH')return 503;return 503;}
