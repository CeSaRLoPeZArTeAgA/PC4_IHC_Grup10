import {randomUUID} from 'node:crypto';
// Sesiones efímeras; no persistir audio ni transcripciones. Node >=22.13.
export function createLiveRelay({Socket=globalThis.WebSocket, env=process.env, maxSessions=8, idleMs=20000, finishMs=700}={}){
 const sessions=new Map();
 const fail=(code,status=503)=>({status,body:{error:code}});
 const ok=body=>({status:200,body});
 const close=s=>{clearTimeout(s.timer);sessions.delete(s.id);try{s.ws.close()}catch{}};
 const touch=s=>{clearTimeout(s.timer);s.timer=setTimeout(()=>close(s),idleMs);s.timer.unref?.()};
 function start(lang){
  if(!['qu','es'].includes(lang))return fail('VOICE_INVALID_LANGUAGE',400);
  if(env.VOICE_LIVE_ENABLED!=='1'||!env.GEMINI_API_KEY||!Socket)return fail('VOICE_LIVE_UNAVAILABLE');
  if(sessions.size>=maxSessions)return fail('VOICE_LIVE_BUSY',429);
  const model=env.GEMINI_LIVE_STT_MODEL||'gemini-3.5-transcribe-live';
  if(!/^gemini-[a-z0-9.-]+$/.test(model))return fail('VOICE_LIVE_CONFIG');
  const url=new URL('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent');url.searchParams.set('key',env.GEMINI_API_KEY);
  let ws;try{ws=new Socket(url)}catch{return fail('VOICE_LIVE_UNAVAILABLE')}
  const s={id:randomUUID(),ws,lang,model,ready:false,error:false,queue:[],bytes:0,final:[],partial:'',began:Date.now(),ending:false,lastFinal:0};sessions.set(s.id,s);touch(s);
  const send=obj=>ws.send(JSON.stringify(obj));
  s.send=send;
  ws.addEventListener('open',()=>{try{send({setup:{model:'models/'+model,generationConfig:{responseModalities:['TEXT']},inputAudioTranscription:{languageCodes:lang==='es'?['es-419']:[]}}})}catch{s.error=true}});
  ws.addEventListener('message',async event=>{try{
   const m=JSON.parse(typeof event.data==='string'?event.data:await event.data.text());
   if(!sessions.has(s.id))return;
   if(m.setupComplete){s.ready=true;for(const q of s.queue)send(q);s.queue=[];return;}
   if(m.error){s.error=true;return;}
   const c=m.serverContent||{};
   if(c.interimInputTranscription?.text)s.partial=c.interimInputTranscription.text.slice(0,4000);
   if(c.inputTranscription?.text){const t=c.inputTranscription.text.trim();if(t){s.final.push(t);s.lastFinal=Date.now();s.partial='';}}
  }catch{s.error=true}});
  ws.addEventListener('error',()=>{s.error=true});ws.addEventListener('close',()=>{s.error=true});
  return ok({id:s.id,model});
 }
 async function handle(action,b){
  if(action==='start')return start(b?.lang);
  if(!b||typeof b!=='object')return fail('VOICE_LIVE_ACTION',400);
  const s=sessions.get(b.id);if(!s)return fail('VOICE_LIVE_SESSION',404);
  if(action==='cancel'){close(s);return ok({cancelled:true})}
  if(s.error){close(s);return fail('VOICE_LIVE_UNAVAILABLE')}
  touch(s);
  if(action==='chunk'){
   if(s.ending||typeof b.audio!=='string'||b.audio.length>90000||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b.audio))return fail('VOICE_INVALID_AUDIO',400);
   const n=Buffer.from(b.audio,'base64').length;if(n<2||n%2||s.bytes+n>16000*2*50){close(s);return fail('VOICE_INVALID_AUDIO',400)}s.bytes+=n;
   const msg={realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:b.audio}}};try{if(s.ready)s.send(msg);else s.queue.push(msg)}catch{close(s);return fail('VOICE_LIVE_UNAVAILABLE')}
   return ok({partial:[...s.final,s.partial].filter(Boolean).join(' '),ready:s.ready});
  }
  if(action==='finish'){
   if(s.ending)return fail('VOICE_LIVE_SESSION',409);s.ending=true;const begin=Date.now();
   try{
    while(!s.ready&&!s.error&&Date.now()-begin<finishMs)await new Promise(r=>setTimeout(r,30));
    if(!s.ready||s.error)return fail('VOICE_LIVE_UNAVAILABLE');
    s.send({realtimeInput:{audioStreamEnd:true}});
    // No usar hipótesis intermedias como texto definitivo. Esperar ventana breve
    // después del fin local; si queda hipótesis pendiente, usar REST completo.
    const deadline=begin+finishMs;while(Date.now()<deadline&&!s.error){await new Promise(r=>setTimeout(r,50));if(s.final.length&&!s.partial&&s.lastFinal>=begin&&Date.now()-s.lastFinal>=120)break;}
    if(s.error||s.partial||!s.final.length||s.bytes===0||s.lastFinal<begin)return fail('VOICE_LIVE_INCOMPLETE');
    return ok({text:s.final.join(' '),lang:s.lang,model:s.model,transport:'live',finalizeMs:Date.now()-begin,totalMs:Date.now()-s.began,experimental:true});
   }catch{return fail('VOICE_LIVE_UNAVAILABLE')}finally{close(s)}
  }
  return fail('VOICE_LIVE_ACTION',404);
 }
 return {handle,closeAll:()=>{for(const s of sessions.values())close(s)},size:()=>sessions.size};
}
