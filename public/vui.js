import {startLiveCapture} from './voice-live.js';
// PC4-ANATOMIA-V42
import {canonicalRegion,regionName,anatomyMessage} from './voice-anatomy.js';
import {audioMime,transcribeBlob,liveOrRest,playVoice,voiceErrorMessage,guidedSilenceMs} from './voice-client.js';
// Voz continua por turnos: VAD en navegador, transcripción servidor, intents/LLM y TTS.
// Una única PWA y un único servidor HTTP. No hay transcripción de micrófono persistente.
import {mountPersonalityPanel} from './personality-ui.js';
import {PERSONALITY_PRESETS,normalizePersonality} from './personality.js';
const el=id=>document.getElementById(id);
// Tarea 1 (Lec-LAB 11): personalidad graduable del asistente del paciente.
let storedPersonality=null;
try{storedPersonality=JSON.parse(localStorage.getItem('triagevoz_personalidad')||'null')}catch{}
const personaPanel=mountPersonalityPanel(document.createElement('div'),{
  title:'Personalidad del asistente',
  hint:'Cambia el tono del asistente: saludo, trato de tú o usted, ejemplos y frases de apoyo. Nunca cambia las reglas de seguridad.',
  initial:storedPersonality,preset:el('persona').value,
  onChange:({personality,preset})=>{
    el('persona').value=preset;
    try{localStorage.setItem('triagevoz_personalidad',JSON.stringify(personality))}catch{}
    el('persona').dispatchEvent(new Event('change',{bubbles:true}));
  }
});
document.querySelector('.integrated-vui .vui-heading').after(personaPanel.element);
el('persona').value=personaPanel.get().preset;
el('persona').addEventListener('change',e=>{if(e.isTrusted&&PERSONALITY_PRESETS[el('persona').value])personaPanel.set(PERSONALITY_PRESETS[el('persona').value])});
window.triagePersonality=()=>personaPanel.get();
window.triageSetPersonality=(p,preset)=>{personaPanel.set(normalizePersonality(p,preset),{silent:true});el('persona').value=personaPanel.get().preset};
function personalityPayload(){const {personality,preset}=personaPanel.get();return {persona:preset,personality}}
let voiceRequest=0,voicePending=false,voicePreferred=true,sessionGeneration=0,transcriptionController=null;let languageSwitch=0,languageChanging=false;
let session='',slots={},busy=false,voiceEnabled=false,micStream=null,ctx=null,recorder=null,monitor=null,source=null,playing=null;
const messages=el('vuiMessages');
// Avatar fotográfico: animación activada durante la reproducción real de la voz.
const avatar=document.createElement('div');avatar.className='doctor-avatar';avatar.dataset.state='idle';
avatar.setAttribute('aria-label','Avatar de la asistente médica virtual');
avatar.innerHTML=`<div class="doctor-avatar-art" aria-hidden="true"><img class="doctor-avatar-photo" src="/doctor-avatar.jpg" alt="" loading="eager"/><span class="doctor-avatar-mouth"></span></div><div class="doctor-avatar-copy"><strong>Dra. TriageVoz</strong><span>Asistente médica virtual</span><span class="doctor-avatar-state" aria-live="polite">En espera</span><div class="doctor-avatar-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>`;
document.querySelector('.integrated-vui .vui-heading').after(avatar);
function setAvatarState(state){avatar.dataset.state=state;avatar.querySelector('.doctor-avatar-state').textContent=({idle:'En espera',listening:'Te escucho',thinking:'Preparando respuesta',speaking:'Hablando'})[state]||'En espera'}
const voiceFinish=document.createElement('button');voiceFinish.type='button';voiceFinish.className='vui-finish';voiceFinish.textContent='Culminar triaje';voiceFinish.hidden=true;
document.querySelector('.integrated-vui').append(voiceFinish);
voiceFinish.onclick=()=>{disableVoice();window.triageNavigate?.('welcome')};
const voiceReceipt=document.createElement('div');voiceReceipt.className='voice-receipt';voiceReceipt.hidden=true;voiceReceipt.setAttribute('role','status');
voiceFinish.before(voiceReceipt);
// PC4-FOTOS-VOZ-V1: fotos opcionales de la molestia también en el asistente de voz.
const voicePhotos=document.createElement('section');voicePhotos.className='voice-photos';voicePhotos.hidden=true;voicePhotos.setAttribute('aria-label','Fotos de la molestia');
voicePhotos.innerHTML='<h3>📷 Fotos de la molestia (opcional)</h3><p class="helper">Si tienes un golpe, herida o hinchazón, añade una foto antes de confirmar el resumen. Se enviará junto con tu caso y solo la verá el personal de salud.</p><div class="voice-photo-slot"></div>';
voiceReceipt.before(voicePhotos);
let lastIndex=0;
function showVoicePhotos(){window.triagePhotos?.mount(voicePhotos.querySelector('.voice-photo-slot'));voicePhotos.hidden=false;}
let voiceRegion='';
const voiceLayout=document.createElement('div');voiceLayout.className='vui-layout';
messages.parentElement.insertBefore(voiceLayout,messages);voiceLayout.append(messages);
const anatomy=document.createElement('section');anatomy.className='voice-anatomy';anatomy.setAttribute('aria-label','Ubicación de la molestia');
anatomy.innerHTML='<h3>¿Dónde sientes la molestia?</h3><p>Al mencionarla, la marcaré aquí. También puedes tocar la zona para corregirla.</p><div class="anatomy-switch"><button type="button" data-view="front" class="active">Frente</button><button type="button" data-view="back">Espalda</button></div><div id="voiceBodyMap"></div><strong id="voiceRegionLabel" role="status">Zona sin indicar</strong>';
voiceLayout.append(anatomy);
const voiceBody=anatomy.querySelector('#voiceBodyMap');
const drawings={front:el('frontView')?.querySelector('svg')?.cloneNode(true),back:el('backView')?.querySelector('svg')?.cloneNode(true)};
let bodyView='front', regionCandidates=[], interviewEnded=false;
const regionLabel=anatomy.querySelector('#voiceRegionLabel');
const regionOptions=document.createElement('div');regionOptions.className='voice-region-options';
const regionOther=document.createElement('button');regionOther.type='button';regionOther.textContent='Otra zona';
const regionClear=document.createElement('button');regionClear.type='button';regionClear.textContent='Quitar selección';
regionOptions.append(regionOther,regionClear);anatomy.append(regionOptions);
const regionSuggestions=document.createElement('div');regionSuggestions.className='voice-region-suggestions';regionSuggestions.hidden=true;anatomy.append(regionSuggestions);
const regionHelp=document.createElement('p');regionHelp.className='helper voice-region-help';regionHelp.setAttribute('aria-live','polite');anatomy.append(regionHelp);
regionOther.onclick=()=>requestRegion('Otra zona');regionClear.onclick=()=>requestRegion('');
const regionAvailable=()=>!!session&&!busy&&!interviewEnded&&!languageChanging;
function syncAnatomy(){
 const enabled=regionAvailable();
 for(const node of voiceBody.querySelectorAll('[data-zone]'))node.setAttribute('aria-disabled',String(!enabled));
 regionOther.disabled=!enabled;regionClear.disabled=!enabled||!voiceRegion;
 regionSuggestions.querySelectorAll('button').forEach(b=>b.disabled=!enabled);
 const text=interviewEnded?'La entrevista ha terminado.':!session?'Inicia la entrevista para seleccionar la zona.':busy?'Espera a que termine el turno.':'Tocar la silueta registra la región sin responder la pregunta actual.';
 if(regionHelp.dataset.message!==text){regionHelp.dataset.message=text;regionHelp.textContent=text;}
}
function localizeShape(node){
 const language=lang(),zone=node.dataset.zone;
 node.setAttribute('aria-label',regionName(zone,language)||zone);
 if(language!=='qu')return;
 const short={'Cabeza':['Uma'],'Tórax':['Qhasqu'],'Abdomen':['Wiksa'],'Nuca':['Kunka','qhipa'],'Espalda alta':['Wasa','hanan'],'Espalda baja (lumbar)':['Wasa','uran'],'Glúteos':['Siki'],'Brazo izquierdo':['Ll. maki'],'Brazo derecho':['P. maki'],'Pierna izquierda':['Ll.'],'Pierna derecha':['P.']};
 node.querySelectorAll('text').forEach((t,i)=>{t.textContent=short[zone]?.[i]||''});
}
function paintBody(){
 const focused=document.activeElement?.dataset?.zone;
 voiceBody.replaceChildren();const draw=drawings[bodyView]?.cloneNode(true);if(!draw)return;
 draw.setAttribute('role','group');draw.setAttribute('aria-label',lang()==='qu'?(bodyView==='front'?'Kurpupa ñawpaqnin':'Kurpupa wasan'):(bodyView==='front'?'Silueta frontal':'Silueta posterior'));
 draw.querySelectorAll('[data-zone]').forEach(zone=>{
  const selected=zone.dataset.zone===voiceRegion;
  zone.classList.toggle('voice-zone-selected',selected);zone.setAttribute('aria-pressed',String(selected));localizeShape(zone);
  zone.onclick=()=>requestRegion(zone.dataset.zone);
  zone.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();requestRegion(zone.dataset.zone)}};
 });
 voiceBody.append(draw);
 regionLabel.textContent=anatomyMessage('marked',voiceRegion,lang());
 anatomy.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===bodyView;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 regionOther.setAttribute('aria-pressed',String(voiceRegion==='Otra zona'));
 regionSuggestions.replaceChildren();regionSuggestions.hidden=interviewEnded||!regionCandidates.length;
 if(!regionSuggestions.hidden){
  const hint=document.createElement('p');hint.textContent='Zonas mencionadas. Si corresponde, selecciona la región principal:';regionSuggestions.append(hint);
  for(const candidate of regionCandidates){const button=document.createElement('button');button.type='button';button.textContent=regionName(candidate,lang());button.onclick=()=>requestRegion(candidate);regionSuggestions.append(button);}
 }
 syncAnatomy();
 if(focused)Array.from(draw.querySelectorAll('[data-zone]')).find(n=>n.dataset.zone===focused)?.focus({preventScroll:true});
}
function resetAnatomy(){voiceRegion='';regionCandidates=[];interviewEnded=false;bodyView='front';paintBody();}
function applyAnatomyState(data){
 const next=canonicalRegion(data.region);const changed=voiceRegion!==next;
 voiceRegion=next;regionCandidates=Array.isArray(data.regionCandidates)?[...new Set(data.regionCandidates.map(canonicalRegion).filter(z=>z&&z!==next))]:[];
 interviewEnded=Boolean(data.ended||data.caseCode);
 if(changed&&next)bodyView=/Espalda|Nuca|Glúteo/.test(next)?'back':'front';
 paintBody();
}
function requestRegion(zone){
 if(!regionAvailable()){syncAnatomy();return;}
 if(zone!==''&&!canonicalRegion(zone))return;
 if(zone===voiceRegion)return;
 // Es un turno anatómico separado: el borrador de respuesta permanece intacto.
 void send('',{regionOnly:true,region:zone});
}
anatomy.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{bodyView=b.dataset.view;paintBody()});
paintBody();

// La silueta se mantiene dentro del flujo de voz, sin saltos al formulario.
document.body.classList.add('form-hidden');
function status(s){el('vuiStatus').textContent=s;if(s==='Escuchando')setAvatarState('listening');else if(['Procesando','Transcribiendo','Iniciando'].includes(s))setAvatarState('thinking');else if(s!=='Respondiendo por voz')setAvatarState('idle')}
function notice(s){el('vuiNotice').textContent=s}
function syncMic(){const b=el('vuiMic');b.classList.toggle('mic-active',voiceEnabled);b.setAttribute('aria-pressed',String(voiceEnabled));b.disabled=voicePending;b.textContent=voicePending?'Solicitando permiso…':voiceEnabled?'■ Detener voz':'🎙 Activar voz';}
async function post(url,body){const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'No se pudo completar la solicitud');return data}
function append(role,text){messages.querySelector('.vui-empty')?.remove();const div=document.createElement('div');div.className='vui-bubble '+(role==='patient'?'from-patient':'from-assistant');const small=document.createElement('small');small.textContent=role==='patient'?'Tú':'TriageVoz';const p=document.createElement('p');p.textContent=text;div.append(small,p);messages.append(div);messages.scrollTop=messages.scrollHeight}
function lang(){return el('language').value==='qu'?'qu':'es'}
function speechRate(){const p=personaPanel.get().personality.paciencia;return p>=7?0.89:p>=4?0.97:1.07}
function renderResult(data){session=data.session;slots=data.slots||{};lastIndex=Number(data.index)||0;applyAnatomyState(data);append('assistant',data.reply);el('vuiProgress').textContent=`Pregunta ${Math.min(data.index+1,4)} de 4 · ${data.mode}`;voiceFinish.hidden=!data.caseCode;if(data.caseCode){voiceReceipt.hidden=false;window.triageSyncPatientCancel?.();voiceReceipt.replaceChildren();const label=document.createElement('p');label.textContent='Caso registrado. Guarda este código para consultar la respuesta médica:';const strong=document.createElement('strong');strong.textContent=data.caseCode;const copy=document.createElement('button');copy.type='button';copy.textContent='Copiar código';copy.onclick=()=>navigator.clipboard?.writeText(data.caseCode);const review=document.createElement('button');review.type='button';review.textContent='Consultar mi caso';review.onclick=()=>window.triageNavigate?.('review',data.caseCode);voiceReceipt.append(label,strong,copy,review);voicePhotos.hidden=true;window.triagePhotos?.reset();if(data.imageCount){const photos=document.createElement('p');photos.textContent='Fotos enviadas con el caso: '+data.imageCount+'.';label.after(photos);}notice('Tu entrevista fue confirmada y guardada. La IA te comunica el código en voz si está activada.');disableVoiceAfterReply=true;}else if(data.route==='confirmacion')notice('No se pudo verificar el registro; intenta nuevamente.');if(data.ended){disableVoiceAfterReply=true;status('Entrevista detenida')}else status('Esperando respuesta')}
let disableVoiceAfterReply=false;
async function start(){
  if(busy)return;const generation=++sessionGeneration;busy=true;status('Iniciando');messages.replaceChildren();
  voiceFinish.hidden=true;
  voiceReceipt.hidden=true;disableVoiceAfterReply=false;
  resetAnatomy();
  voicePhotos.hidden=true;window.triagePhotos?.reset();
  try{const data=await post('/api/assistant/start',{lang:lang(),...personalityPayload(),patient:window.triagePatientIdentity?.()});if(generation!==sessionGeneration)return;renderResult(data);showVoicePhotos();syncMic();el('vuiSend').disabled=false;await speak(data.reply,data.lang)}
  catch(e){status('Error');notice(e.message)}finally{busy=false;syncAnatomy();if(voiceEnabled&&session)listen()}
}
async function send(value,options={}){
  const regionOnly=options.regionOnly===true,zone=options.region;
  const text=regionOnly?anatomyMessage('selected',zone,lang()):String(value||'').trim();
  if(!text||busy||languageChanging||!session||(regionOnly&&interviewEnded))return;
  const generation=sessionGeneration;busy=true;stopRecording();syncAnatomy();el('vuiSend').disabled=true;append('patient',text);if(!regionOnly)el('vuiInput').value='';status('Procesando');
  try{const data=await post('/api/assistant/reply',{session,text:regionOnly?'':text,lang:lang(),...personalityPayload(),provider:lang()==='qu'?'gemini':el('vuiProvider').value,consent:true,...(regionOnly?{regionOnly:true,region:zone}:{}),...(!regionOnly&&lastIndex>=4?{images:window.triagePhotos?.list()||[]}:{})});if(generation!==sessionGeneration)return;renderResult(data);await speak(data.reply,data.lang);if(disableVoiceAfterReply){disableVoice();disableVoiceAfterReply=false}}
  catch(e){notice(e.message);status('Error')}
  finally{busy=false;syncAnatomy();el('vuiSend').disabled=!session;if(voiceEnabled&&session)listen()}
}
async function speak(text,language=lang(),force=false){
 if(language!==lang()||(!force&&!voiceEnabled&&!el('speak').checked))return;
 status('Respondiendo por voz');const controller=new AbortController();playing=controller;
 try{await playVoice(text,language,{signal:controller.signal,onPlaying:()=>setAvatarState('speaking'),rate:speechRate()});}
 catch{if(!controller.signal.aborted)notice('La lectura por voz no está disponible. Puedes continuar leyendo o repetir.');}
 finally{if(playing===controller)playing=null;setAvatarState('idle');}
}
function stopRecording(){
  if(monitor)cancelAnimationFrame(monitor);monitor=null;
  if(recorder?.state==='recording')recorder.stop();recorder=null;
  try{source?.disconnect()}catch{}source=null;
}
async function enableVoice(){
  if(voiceEnabled||voicePending||languageChanging)return;const request=++voiceRequest;voicePending=true;syncMic();
  try{
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Este navegador no permite capturar audio.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});if(request!==voiceRequest){stream.getTracks().forEach(t=>t.stop());return;}micStream=stream;
    ctx=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
    if(request!==voiceRequest)return;voiceEnabled=true;syncMic();notice('Micrófono activo: habla normalmente; el envío es automático al terminar cada turno.');
    if(!busy&&session)listen();
  }catch(e){if(request===voiceRequest){disableVoice();notice('No se pudo activar el micrófono: '+e.message)}}finally{if(request===voiceRequest){voicePending=false;syncMic()}}
}
function disableVoice(){voiceRequest++;transcriptionController?.abort();transcriptionController=null;voicePending=false;voiceEnabled=false;stopRecording();playing?.abort();playing=null;micStream?.getTracks().forEach(t=>t.stop());micStream=null;ctx?.close();ctx=null;syncMic();status('Modo texto');setAvatarState('idle')}
async function listen(){
 if(!voiceEnabled||!session||busy||languageChanging||!micStream||recorder?.state==='recording')return;
 const mime=audioMime();const generation=voiceRequest,language=lang();
 const parts=[];let heard=false,silentSince=0,started=performance.now();const silenceMs=guidedSilenceMs(personaPanel.get().personality.paciencia>=7?'pausado':'normal');
 recorder=new MediaRecorder(micStream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:48000});
 source=ctx.createMediaStreamSource(micStream);const analyser=ctx.createAnalyser();analyser.fftSize=2048;source.connect(analyser);
 const signal=new Float32Array(analyser.fftSize);const current=recorder;const live=startLiveCapture(ctx,micStream,language);await live.attached;if(generation!==voiceRequest||!voiceEnabled||recorder!==current){live.cancel();return;}
 current.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
 current.onstop=async()=>{
   if(busy){live.cancel();return;} // Un envío por texto nunca reenvía una grabación anterior.
   if(generation!==voiceRequest||!voiceEnabled||!heard||!parts.length){live.cancel();if(voiceEnabled&&!busy)setTimeout(listen,300);return}
   status('Transcribiendo');busy=true;syncAnatomy();const stoppedAt=performance.now();
   try{
     const blob=new Blob(parts,{type:current.mimeType||'audio/webm'});
     const controller=new AbortController();transcriptionController=controller;const data=await liveOrRest(live,blob,language,controller.signal,transcribeBlob);if(transcriptionController===controller)transcriptionController=null;
     if(generation!==voiceRequest||language!==lang()){busy=false;syncAnatomy();return;}
     if(data.error)throw Error(data.error);
     if(!data.text?.trim())throw Error('No se reconocieron palabras.');
     console.info('[voice:latency]',{lang:language,transport:data.transport||'rest',silenceMs,afterStopMs:Math.round(performance.now()-stoppedAt)});el('vuiInput').value=data.text;
   }catch(e){if(generation!==voiceRequest){busy=false;syncAnatomy();return;}disableVoice();notice(voiceErrorMessage(e));status('Puedes escribir');busy=false;syncAnatomy();return}
   busy=false;send(el('vuiInput').value);
 };
 current.start(100);status('Escuchando');
 function frame(){
   if(current.state!=='recording'||!voiceEnabled)return;
   analyser.getFloatTimeDomainData(signal);let sum=0;for(const v of signal)sum+=v*v;const rms=Math.sqrt(sum/signal.length);
   const now=performance.now();if(rms>0.022){heard=true;silentSince=0}
   else if(heard&&!silentSince)silentSince=now;
   if((heard&&silentSince&&now-silentSince>=silenceMs&&now-started>900)||now-started>14000){stopRecording();return}
   monitor=requestAnimationFrame(frame);
 }
 monitor=requestAnimationFrame(frame);
}
el('vuiStart').onclick=async()=>{if(busy)return;stopRecording();session='';if(voicePreferred&&!voiceEnabled&&!voicePending)await enableVoice();await start()};
el('vuiSend').onclick=()=>send(el('vuiInput').value);
el('vuiInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send(el('vuiInput').value)}});
el('vuiMic').onclick=()=>{voicePreferred=!voiceEnabled;if(voiceEnabled)disableVoice();else enableVoice()};
window.triageVoiceEnter=()=>{voicePreferred=true;syncMic();enableVoice()};
window.triageVoiceStop=()=>{sessionGeneration++;languageChanging=false;disableVoice();el('vuiStart').disabled=false;};
// PC4-REINICIO-VOZ-POR-CANCELACION
// Se bloquea la cancelación durante solicitudes pendientes para no interrumpir un guardado.
window.triageVoiceCanCancel=()=>!busy&&voiceReceipt.hidden;
window.triageVoiceReset=()=>{
 sessionGeneration++;languageChanging=false;disableVoice();el('vuiStart').disabled=false;
 session='';slots={};disableVoiceAfterReply=false;
 resetAnatomy();voiceFinish.hidden=true;voiceReceipt.hidden=true;
 voicePhotos.hidden=true;window.triagePhotos?.reset();lastIndex=0;
 el('vuiInput').value='';el('vuiProgress').textContent='';
 el('vuiSend').disabled=true;el('vuiMic').disabled=true;
 messages.replaceChildren();
 const texto=document.createElement('p');texto.className='vui-empty';
 texto.textContent='Pulsa «Iniciar» para comenzar la entrevista.';messages.append(texto);
 status('Sin iniciar');
};

// PC4-VOZ-NATURAL-V44: cambio de idioma sin perder las respuestas registradas.
el('language').addEventListener('change',()=>{
 const token=++languageSwitch,language=lang(),active=document.body.dataset.screen==='voice',resume=active&&voicePreferred;
 languageChanging=active;disableVoice();
 el('vuiStart').textContent='Iniciar en '+(language==='qu'?'quechua':'español');
 notice(language==='qu'?'Quechua sureño experimental: requiere Gemini para audio. Texto y respuestas asistidas disponibles; comprueba toda transcripción.':'Español: reconocimiento y síntesis de voz desde el servidor, o entrada por texto.');
 if(!active){session='';resetAnatomy();el('vuiSend').disabled=true;el('vuiMic').disabled=true;return;}
 const generation=sessionGeneration;
 el('vuiSend').disabled=true;el('vuiMic').disabled=true;el('vuiStart').disabled=true;
 const current=()=>token===languageSwitch&&generation===sessionGeneration&&document.body.dataset.screen==='voice'&&language===lang();
 void (async()=>{
  while(busy&&current())await new Promise(resolve=>setTimeout(resolve,50));
  if(!current())return;
  if(!session){languageChanging=false;el('vuiStart').disabled=false;syncMic();if(resume)await enableVoice();return;}
  busy=true;syncAnatomy();
  try{const data=await post('/api/assistant/reply',{session,text:'',lang:language,languageOnly:true,...personalityPayload()});if(!current())return;
   if(data.session!==session)throw Error('La sesión anterior ya no está disponible. Inicia una nueva entrevista.');
   if(!voiceReceipt.hidden){append('assistant',data.reply);}else renderResult(data);
   await speak(data.reply,language,resume);
  }catch(e){if(current())notice(e.message);}finally{busy=false;if(current()){languageChanging=false;syncAnatomy();el('vuiStart').disabled=false;el('vuiSend').disabled=!session;syncMic();if(resume&&!interviewEnded&&voiceReceipt.hidden)await enableVoice();}}
 })();
});
