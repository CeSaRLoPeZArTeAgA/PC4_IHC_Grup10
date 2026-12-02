import {captureVoice,transcribeBlob,liveOrRest,playVoice,voiceErrorMessage,prefetchVoice,guidedSilenceMs} from './voice-client.js';
import {translateUiText,QUECHUA} from './i18n-dictionary.js';
import {clinicalReview} from './clinical-review.js';
// PC4-MAYUSCULAS-PACIENTE-V1: normalización visual de pacientes
const $=id=>document.getElementById(id);
const keys=['motivo','inicio','intensidad','adicionales'];
const questions=[
['¿Qué molestia sientes?','Cuéntanos qué sientes, con tus propias palabras.'],
['¿Cuándo comenzó la molestia?','¿Hace cuánto tiempo empezó?'],
['¿Qué intensidad tiene la molestia?','¿Es leve, moderada o muy fuerte? Es una percepción personal.'],
['¿Notas alguna otra molestia?','¿Hay algo más que quieras contar? Si no, escribe "no".']];
let session={alias:'Paciente de prueba',region:'',answers:{motivo:'',inicio:'',intensidad:'',adicionales:''},summary:'',priority:'',images:[]},question=0,step=0,sent=null;
const zones=['Cabeza','Tórax','Abdomen','Espalda alta','Espalda baja (lumbar)','Nuca','Glúteos','Brazo izquierdo','Brazo derecho','Pierna izquierda','Pierna derecha','Otra zona'];
let currentView='front';
function switchView(view,auto=false){
currentView=view;
const isFront=view==='front';
if($('tabFront'))$('tabFront').classList.toggle('active',isFront);
if($('tabBack'))$('tabBack').classList.toggle('active',!isFront);
if($('tabFront'))$('tabFront').setAttribute('aria-selected',isFront?'true':'false');
if($('tabBack'))$('tabBack').setAttribute('aria-selected',!isFront?'true':'false');
if($('frontView'))$('frontView').hidden=!isFront;
if($('backView'))$('backView').hidden=isFront;
if($('viewHint'))$('viewHint').textContent=(isFront?'Vista anterior (frente)':'Vista posterior (espalda)')+' · Toca una zona';
if(!auto)msg(isFront?'Mostrando vista frontal del cuerpo':'Mostrando vista posterior, espalda');
}
if($('tabFront'))$('tabFront').onclick=()=>switchView('front');
if($('tabBack'))$('tabBack').onclick=()=>switchView('back');
// Personalización continua: persistencia de preferencias, ritmo (>10s) y errores (umbral >=2)
let userProfile={
  language:'es',
  contrast:false,
  large:false,
  speak:false,
  rhythm:'normal',
  avgTimePerQuestion:0,
  questionTimes:[],
  errorCount:0,
  proactiveOffered:false
};

function saveProfile(){
  userProfile.language=$('language').value;
  userProfile.contrast=$('contrast').checked;
  userProfile.large=$('large').checked;
  userProfile.speak=$('speak').checked;
  document.body.classList.toggle('high',userProfile.contrast);
  document.body.classList.toggle('large',userProfile.large);
  // El documento completo también debe adoptar el contraste/tamaño, no solo body.
  document.documentElement.classList.toggle('high',userProfile.contrast);
  document.documentElement.classList.toggle('large',userProfile.large);
  window.triageSyncHomeAccessibility?.();
  localStorage.setItem('triagevoz_user_profile',JSON.stringify(userProfile));
  localStorage.setItem('triagevoz_prefs_demo',JSON.stringify({
    language:userProfile.language,
    contrast:userProfile.contrast,
    large:userProfile.large,
    speak:userProfile.speak
  }));
  updateProfileUI();
  scheduleRemoteProfileSave();
}
let profileTimer,profileReady=false;
function profileKey(){return ($('profileId')?.value||'').trim()}
function scheduleRemoteProfileSave(){
  if(!profileReady)return;
  clearTimeout(profileTimer);
  profileTimer=setTimeout(async()=>{
    if(!/^[a-zA-Z0-9_-]{3,45}$/.test(profileKey()))return;
    try{await fetch('/api/profiles',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({id:profileKey(),profile:{...userProfile,...(window.triagePersonality?{persona:window.triagePersonality().preset,personality:window.triagePersonality().personality}:{persona:$('persona').value})}})});$('profileState').textContent='Preferencias guardadas en servidor'}catch{$('profileState').textContent='Preferencias locales; servidor no disponible'}
  },700);
}
async function loadRemoteProfile(){
  if(!/^[a-zA-Z0-9_-]{3,45}$/.test(profileKey())){$('profileState').textContent='Usa 3–45 letras, números, guiones o _';return}
  try{const r=await fetch('/api/profiles?id='+encodeURIComponent(profileKey()));const data=await r.json();if(!r.ok)throw Error();profileReady=true;if(data.profile){userProfile={...userProfile,...data.profile};$('language').value=userProfile.language||'es';$('contrast').checked=!!userProfile.contrast;$('large').checked=!!userProfile.large;$('speak').checked=!!userProfile.speak;if(window.triageSetPersonality)window.triageSetPersonality(data.profile.personality,data.profile.persona);else $('persona').value=data.profile.persona||'acompanante';saveProfile();$('profileState').textContent='Perfil recuperado'}else{saveProfile();$('profileState').textContent='Perfil nuevo creado'}}catch{$('profileState').textContent='No se pudo cargar el perfil'}
}
$('loadProfile').onclick=loadRemoteProfile;
$('profileId').addEventListener('input',()=>{profileReady=false;$('profileState').textContent='Pulsa Cargar perfil'});
$('persona').addEventListener('change',saveProfile);

function updateProfileUI(){
  const rEl=$('profRhythm'),eEl=$('profErrors'),aEl=$('profAdaptation');
  if(rEl)rEl.textContent=userProfile.rhythm==='pausado'?'Ritmo: Pausado (>10s) · Voz lenta':'Ritmo: Normal (≤10s)';
  if(eEl)eEl.textContent='Correcciones: '+userProfile.errorCount;
  if(aEl){
    if(userProfile.errorCount>=2)aEl.textContent='Asistencia adaptativa activada';
    else if(userProfile.rhythm==='pausado')aEl.textContent='Modo paciente activo';
    else aEl.textContent='Modo estándar';
  }
}

try{
  const saved=JSON.parse(localStorage.getItem('triagevoz_user_profile')||localStorage.getItem('triagevoz_prefs_demo')||'{}');
  userProfile={...userProfile,...saved};
  $('language').value=userProfile.language||'es';
  $('contrast').checked=!!userProfile.contrast;
  $('large').checked=!!userProfile.large;
  $('speak').checked=!!userProfile.speak;
}catch{}
saveProfile();

['language','contrast','large','speak'].forEach(k=>$(k).addEventListener('change',saveProfile));

// PC4-ESTADOS-BOTONES-V1
let guidedRecognition=null,guidedSpeech=null,guidedListening=false,guidedSpeaking=false;
// PC4-DICTADO-CALMA-V1
let guidedDictationCleanup=null,guidedDictationStop=null,guidedHelpOffered=false;
const GUIDED_HELP_MS=30000;
function activeControl(button,active){
 if(!button)return;
 button.classList.toggle('pc4-working',active);
 button.setAttribute('aria-pressed',String(active));
 if(button.id==='dictate'||button.hasAttribute('data-saytarget')){
  if(active)button.dataset.pc4Recording='true';else delete button.dataset.pc4Recording;
 }
}
function cancelGuidedHelp(){clearTimeout(questionTimer);questionTimer=null;}
function armGuidedHelp(){
 cancelGuidedHelp();
 if($('answer').value.trim()){$('rhythmHint').hidden=true;$('simplify').classList.remove('highlight-pulse');return;}
 if(step!==3||$('p3').hidden||$('patient').hidden||document.body.dataset.screen!=='form'||guidedListening||guidedSpeaking||guidedHelpOffered)return;
 questionTimer=setTimeout(()=>{
  questionTimer=null;
  if(step!==3||$('p3').hidden||$('patient').hidden||document.body.dataset.screen!=='form'||guidedListening||guidedSpeaking||$('answer').value.trim())return;
  guidedHelpOffered=true;
  const hint=$('rhythmHint');hint.hidden=false;
  hint.textContent=$('language').value==='qu'?'Ama utqaychu. Munaspayki, aswan facil tapuyta uyariy.':'💡 Puedes tomarte tu tiempo. Si necesitas ayuda, pulsa «Explicar más fácil».';
  // Sugerencia solo visual: nunca interrumpe ni se introduce en el dictado.
 },GUIDED_HELP_MS);
}
function syncGuidedControls(){
 const blocked=guidedListening||guidedSpeaking;
 $('zoneNext').disabled=blocked||!$('region').value.trim();
 $('qNext').disabled=blocked||!$('answer').value.trim();
 $('dictate').disabled=guidedSpeaking;
 document.querySelectorAll('[data-saytarget]').forEach(b=>b.disabled=guidedSpeaking);
 $('repeat').disabled=guidedListening;
 $('simplify').disabled=guidedListening;
}
function stopGuidedAudio(){
 guidedVoiceNotice();cancelGuidedHelp();guidedDictationCleanup?.();guidedDictationCleanup=null;guidedDictationStop=null;
 const old=guidedRecognition;guidedRecognition=null;guidedListening=false;
 if(old){try{old.abort()}catch{}}
 const speech=guidedSpeech;guidedSpeech=null;guidedSpeaking=false;
 if(speech)speech.controller.abort();
 for(const b of document.querySelectorAll('#patient .pc4-working'))activeControl(b,false);
 syncGuidedControls();
}
window.triageStopGuidedAudio=stopGuidedAudio;
function voiceLang(){return $('language').value==='qu'?'qu':'es';}
function guidedText(s,lang){if(lang!=='qu')return s;if(s.startsWith('Seleccionaste ')){const z=s.slice('Seleccionaste '.length);return 'Akllarqanki: '+(QUECHUA[z]||'kurpu kiti');}return translateUiText(s,'qu');}
function guidedVoiceNotice(text=''){
 let node=$('pc4VoiceNotice');if(!node){node=document.createElement('p');node.id='pc4VoiceNotice';node.className='helper';node.setAttribute('role','status');node.setAttribute('aria-live','polite');}
 const panel=$('p'+step);if(panel&&!panel.contains(node))panel.append(node);
 node.textContent=text?translateUiText(text,voiceLang()):'';node.hidden=!text;
}
function msg(s,button=null){
 if(guidedListening||(!userProfile.speak&&!button))return;
 const prior=guidedSpeech;guidedSpeech=null;if(prior){prior.controller.abort();activeControl(prior.button,false);}
 const controller=new AbortController(),lang=voiceLang(),text=guidedText(s,lang);guidedVoiceNotice();if(lang==='qu'&&text===s){guidedSpeaking=false;guidedVoiceNotice('La lectura por voz no está disponible. Puedes continuar leyendo o repetir.');syncGuidedControls();return;}
 cancelGuidedHelp();guidedSpeech={controller,button};guidedSpeaking=true;activeControl(button,true);syncGuidedControls();
 void playVoice(text,lang,{signal:controller.signal,rate:userProfile.rhythm==='pausado'?0.88:1}).catch(()=>{if(!controller.signal.aborted)guidedVoiceNotice('La lectura por voz no está disponible. Puedes continuar leyendo o repetir.');}).finally(()=>{if(guidedSpeech?.controller!==controller)return;guidedSpeech=null;guidedSpeaking=false;activeControl(button,false);syncGuidedControls();armGuidedHelp();if(userProfile.speak&&step===3&&question+1<questions.length&&s===questions[question][0])void prefetchVoice(guidedText(questions[question+1][0],lang),lang);});
}
// PC4-VOZ-NATURAL-V44: conservar la pregunta y el texto escrito al cambiar idioma.
let guidedSimple=false;
function guidedQuestionText(){return questions[question][guidedSimple?1:0];}
function readGuidedStep(){
 if(document.body.dataset.screen!=='form'||$('patient').hidden)return;
 const phrase={0:'Comenzar el pre-triaje',1:'Puedes tocar o escribir dónde sientes la molestia.',2:'Si tienes un golpe, herida, hinchazón o mancha en la piel, puedes tomarle una foto para que el personal de salud la vea. Puedes adjuntar hasta 3 fotos.',4:'Revisa únicamente los datos que confirmaste. La IA no emite un diagnóstico.',5:'Triaje registrado correctamente. En espera de respuesta del personal de salud.'}[step];
 if(step===3)msg(guidedQuestionText());else if(phrase)msg(phrase);
}
window.triageReadGuidedStep=readGuidedStep;
$('language').addEventListener('change',()=>{stopGuidedAudio();queueMicrotask(()=>{if(document.body.dataset.screen==='form'){if(step===3){$('questionLabel').textContent=guidedQuestionText();pc4Consent.hidden=voiceLang()==='qu';}readGuidedStep();}});});
$('speak').addEventListener('change',()=>{if(!$('speak').checked)stopGuidedAudio();else readGuidedStep();});

function recordCorrection(reason){
  userProfile.errorCount=(userProfile.errorCount||0)+1;
  saveProfile();
  if(userProfile.errorCount>=2&&!userProfile.proactiveOffered){
    userProfile.proactiveOffered=true;
    const b=$('adaptiveBanner');
    if(b)b.hidden=false;
    msg('Hemos notado varias correcciones. Puedes activar ayudas de lectura o letra más grande.');
  }
}

$('actEnableVoice').onclick=()=>{
  $('speak').checked=true;
  userProfile.speak=true;
  saveProfile();
  $('adaptiveBanner').hidden=true;
  msg('Lectura por voz activada.');
};
$('actLargeText').onclick=()=>{
  $('large').checked=true;
  userProfile.large=true;
  saveProfile();
  $('adaptiveBanner').hidden=true;
};
$('actSimplify').onclick=()=>{
  if(step===3){
    guidedSimple=true;
    $('questionLabel').textContent=questions[question][1];
    msg(questions[question][1],$('simplify'));
  }
  $('adaptiveBanner').hidden=true;
};
$('actDismiss').onclick=()=>{
  $('adaptiveBanner').hidden=true;
};

let questionStartTime=0,questionTimer=null;

function show(n){
  stopGuidedAudio();
  if(n!==4)pc4ReviewRun++;
  if(n!==3)clearTimeout(questionTimer);
  if(n!==2)photoCameraStop();
  step=n;
  for(const i of [0,1,2,3,4,5])$('p'+i).hidden=i!==n;
  $('stage').textContent=n===5?'Estado de envío':('Paso '+({0:1,1:2,2:3,3:4,4:5}[n])+' de 5');
  if(n===0){pc4ConsentBox.checked=false;pc4ReviewRun++;pc4ReviewNarrative=null;}
  if(n===3){pc4Consent.hidden=$('language').value==='qu';renderQuestion();}
  if(n===2){$('photoSlot').append($('photoWidget'));renderPhotos();}
  if(n===4)renderReview();
  syncGuidedControls();
  if(n!==3)readGuidedStep();
}
function showTab(which){for(const id of ['patient','doctor']){$(id).hidden=id!==which;$(id+'Tab').classList.toggle('active',id===which)}if(which==='doctor')loadRooms()}
function patientTab(active){showTab(active?'patient':'doctor')}
// Los botones heredados se mantienen como referencias internas, sin navegación de roles.
// navigation.js gestiona todas las pantallas exclusivamente desde la bienvenida.
zones.forEach(z=>{const b=document.createElement('button');b.type='button';b.textContent=z;b.dataset.canonicalZone=z;b.onclick=()=>{$('region').value=z;session.region=z;paintZone();msg('Seleccionaste '+z)};$('zones').append(b)});
function paintZone(){
 const region=$('region').value.trim();
 syncGuidedControls();
$('zoneHint').textContent=region?'Región declarada: '+region:'Falta seleccionar una región.';
const translatedZone=zones.find(z=>QUECHUA[z]?.toLowerCase()===region.toLowerCase());const lower=(translatedZone||region).toLowerCase();
const isBackKeyword=lower.includes('espalda')||lower.includes('lumbar')||lower.includes('nuca')||lower.includes('glúteo')||lower.includes('gluteo')||lower.includes('cintura')||lower.includes('omoplato');
const isFrontKeyword=lower.includes('tórax')||lower.includes('torax')||lower.includes('pecho')||lower.includes('abdomen')||lower.includes('vientre')||lower.includes('barriga');
if(isBackKeyword&&currentView!=='back')switchView('back',true);
else if(isFrontKeyword&&currentView!=='front')switchView('front',true);
Array.from($('zones').children).forEach(b=>{
const bLower=(b.dataset.canonicalZone||b.textContent).toLowerCase();
const isSel=(bLower===lower)||(lower==='espalda'&&bLower.includes('espalda'));
 b.classList.toggle('selected',isSel);
 b.setAttribute('aria-pressed',String(isSel));
});
document.querySelectorAll('.body-part').forEach(p=>{
const pZone=(p.dataset.zone||'').toLowerCase();
const isSel=(pZone===lower)||(lower==='espalda'&&pZone.includes('espalda'));
 p.classList.toggle('selected',isSel);
 p.setAttribute('aria-pressed',String(isSel));
});
}
$('region').oninput=paintZone;
document.querySelectorAll('.body-part').forEach(part=>{
const select=()=>{const z=part.dataset.zone;if(!z)return;$('region').value=z;session.region=z;paintZone();msg('Seleccionaste '+z)};
part.onclick=select;
part.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}};
});
// PC4-SILENCIO-5S-V1
// PC4-SILENCIO-5S-V2: reloj acústico independiente del reconocedor
function dictate(target,button){
 if(guidedSpeaking)return;
 if(guidedRecognition){if(guidedRecognition.button===button)guidedDictationStop?.();return;}
 cancelGuidedHelp();const controller=new AbortController(),lang=voiceLang(),base=target.id==='region'?'':target.value.trim();
 const token={button,abort:()=>{controller.abort();capture?.cancel();}};let capture;
 guidedVoiceNotice();guidedRecognition=token;guidedListening=true;activeControl(button,true);syncGuidedControls();
 const current=()=>guidedRecognition===token&&!controller.signal.aborted&&voiceLang()===lang;
 const finish=()=>{if(guidedRecognition!==token)return;guidedRecognition=null;guidedDictationCleanup=null;guidedDictationStop=null;guidedListening=false;activeControl(button,false);syncGuidedControls();armGuidedHelp();};
 const fail=e=>{if(!current())return;finish();guidedVoiceNotice(voiceErrorMessage(e));};
 capture=captureVoice({lang,silenceMs:guidedSilenceMs(userProfile.rhythm),maxMs:45000,onError:fail,onBlob:async (blob,live)=>{if(!current()){live?.cancel();return;}guidedDictationStop=null;guidedVoiceNotice('Transcribiendo');const stoppedAt=performance.now();try{const data=await liveOrRest(live,blob,lang,controller.signal,(...args)=>transcribeBlob(...args));if(!current())return;if(!data.text?.trim())throw Error('Sin palabras');console.info('[voice:latency]',{lang,transport:data.transport||'rest',silenceMs:guidedSilenceMs(userProfile.rhythm),afterStopMs:Math.round(performance.now()-stoppedAt)});target.value=[base,data.text.trim()].filter(Boolean).join(' ');target.dispatchEvent(new Event('input',{bubbles:true}));guidedVoiceNotice();finish();}catch(e){fail(e);}}});
 guidedDictationCleanup=()=>token.abort();guidedDictationStop=()=>capture.stop();
}
document.querySelectorAll('[data-saytarget]').forEach(b=>b.onclick=()=>dictate($(b.dataset.saytarget),b));
$('answer').addEventListener('input',()=>{syncGuidedControls();armGuidedHelp();});
syncGuidedControls();
$('begin').onclick=()=>{const patient=window.triagePatientIdentity?.();if(!patient){alert('Primero registra tu DNI y nombre.');window.triageNavigate?.('identity');return;}session.alias=patient.nombre.slice(0,35);session.dni=patient.dni;session.nombre=patient.nombre;show(1)};
$('zoneNext').onclick=()=>{
  if($('zoneNext').disabled)return;
  session.region=$('region').value.trim().slice(0,90);
  if(!session.region){
    $('zoneHint').textContent='Indica una zona antes de continuar.';
    recordCorrection('Avanzar sin zona seleccionada');
    return;
  }
  question=0;
  show(2);
};

// PC4-FOTOS-V1: paso opcional para adjuntar hasta 3 fotos de la molestia (golpe, herida, hinchazón).
// Se comprimen en el navegador a JPEG (máx. 1280 px); al redibujarlas se descartan los metadatos (GPS, cámara).
const PHOTO_MAX=3,PHOTO_SIDE=1280;
let photoBusy=false;
function photoDecode(file){
  if(window.createImageBitmap)return createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>photoDecodeImg(file));
  return photoDecodeImg(file);
}
function photoDecodeImg(file){
  return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('formato'))};img.src=url;});
}
function photoToJpeg(src,w,h){
  const scale=Math.min(1,PHOTO_SIDE/Math.max(w,h));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  canvas.getContext('2d').drawImage(src,0,0,canvas.width,canvas.height);
  for(const quality of [0.82,0.7,0.55]){const url=canvas.toDataURL('image/jpeg',quality);if(url.length*0.75<1400000)return url;}
  throw Error('tamaño');
}
async function photoCompress(file){
  if(!/^image\//.test(file.type||'image/'))throw Error('formato');
  const src=await photoDecode(file);
  try{return photoToJpeg(src,src.width,src.height);}finally{src.close?.();}
}
// PC4-CAMARA-EN-VIVO-V1: "Tomar foto" enciende la cámara dentro de la página (laptop o celular).
// Si el navegador no permite la cámara (p. ej. http sin HTTPS fuera de localhost), se usa la cámara del sistema.
let photoStream=null,photoFacing='environment';
const photoLiveSupported=()=>!!(window.isSecureContext&&navigator.mediaDevices?.getUserMedia);
function photoCameraStop(){
  photoStream?.getTracks().forEach(t=>t.stop());photoStream=null;
  const video=$('photoVideo');if(video)video.srcObject=null;
  $('photoCameraPanel').hidden=true;
}
async function photoCameraOpen(){
  photoCameraStop();
  $('photoStatus').textContent='Encendiendo la cámara… Si el navegador lo pide, pulsa «Permitir».';
  try{
    photoStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:photoFacing},width:{ideal:1920},height:{ideal:1080}},audio:false});
  }catch(e){
    photoStream=null;
    $('photoStatus').textContent=e?.name==='NotAllowedError'?'No se dio permiso para usar la cámara. Actívalo en el candado de la barra de direcciones o usa «Elegir de la galería».':e?.name==='NotFoundError'?'No se encontró ninguna cámara en este equipo. Usa «Elegir de la galería».':'No se pudo encender la cámara (puede estar en uso por otra aplicación). Usa «Elegir de la galería».';
    return;
  }
  if(!$('photoWidget').offsetParent){photoCameraStop();return;}
  const video=$('photoVideo');video.srcObject=photoStream;
  $('photoCameraPanel').hidden=false;
  const cams=await navigator.mediaDevices.enumerateDevices().then(d=>d.filter(x=>x.kind==='videoinput').length).catch(()=>1);
  $('photoSwitch').hidden=cams<2;
  $('photoStatus').textContent='Apunta la cámara a la zona de la molestia y pulsa «Capturar».';
  $('photoShoot').focus();
}
$('photoShoot').onclick=()=>{
  const video=$('photoVideo');
  if(!photoStream||!video.videoWidth){$('photoStatus').textContent='La cámara aún se está preparando. Inténtalo de nuevo.';return;}
  try{session.images.push(photoToJpeg(video,video.videoWidth,video.videoHeight));}
  catch{$('photoStatus').textContent='No se pudo capturar la foto. Inténtalo de nuevo.';return;}
  photoCameraStop();renderPhotos();msg('Foto capturada.');
};
$('photoSwitch').onclick=()=>{photoFacing=photoFacing==='environment'?'user':'environment';photoCameraOpen();};
$('photoCameraClose').onclick=()=>{photoCameraStop();renderPhotos();};
window.addEventListener('pagehide',photoCameraStop);
// PC4-FOTOS-VOZ-V1: el asistente de voz reutiliza el mismo componente de fotos.
new MutationObserver(()=>photoCameraStop()).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
window.triagePhotos={
  mount(container){container.append($('photoWidget'));renderPhotos();},
  list:()=>Array.isArray(session.images)?session.images.slice():[],
  reset(){photoCameraStop();session.images=[];renderPhotos();}
};
function renderPhotos(){
  if(!Array.isArray(session.images))session.images=[];
  const list=$('photoList'),n=session.images.length;
  list.replaceChildren();
  session.images.forEach((url,i)=>{
    const li=document.createElement('li'),img=document.createElement('img'),remove=document.createElement('button');
    img.src=url;img.alt='Foto '+(i+1)+' de la molestia';
    remove.type='button';remove.textContent='✕ Quitar';remove.setAttribute('aria-label','Quitar foto '+(i+1));
    remove.onclick=()=>{session.images.splice(i,1);recordCorrection('Foto quitada');renderPhotos();$('photoStatus').textContent='Foto quitada.';};
    li.append(img,remove);list.append(li);
  });
  const full=n>=PHOTO_MAX;
  $('photoCamera').disabled=$('photoGallery').disabled=full||photoBusy;
  $('photoNext').disabled=photoBusy;
  $('photoNext').textContent=n?'Continuar con '+n+' foto'+(n>1?'s':'')+' →':'Continuar sin fotos →';
  if(!photoBusy)$('photoStatus').textContent=full?'Llegaste al máximo de '+PHOTO_MAX+' fotos. Quita una si quieres cambiarla.':n?'Tienes '+n+' de '+PHOTO_MAX+' fotos. Puedes añadir otra o continuar.':'Aún no has añadido fotos. Este paso es opcional.';
}
async function photoAdd(files){
  if(!Array.isArray(session.images))session.images=[];
  const room=PHOTO_MAX-session.images.length,list=[...files].slice(0,Math.max(0,room));
  if(!list.length)return;
  photoBusy=true;renderPhotos();$('photoStatus').textContent='Preparando foto…';
  let failed=0;
  for(const file of list){try{session.images.push(await photoCompress(file));}catch{failed++;}}
  photoBusy=false;renderPhotos();
  if(failed)$('photoStatus').textContent=(failed===1?'No se pudo usar una de las fotos.':'No se pudieron usar '+failed+' fotos.')+' Intenta con otra foto en formato JPG o PNG.';
  else if(files.length>list.length)$('photoStatus').textContent='Solo se añadieron '+list.length+' foto(s): el máximo es '+PHOTO_MAX+'.';
  else msg(list.length===1?'Foto añadida.':list.length+' fotos añadidas.');
}
for(const [button,input] of [['photoCamera','photoCameraInput'],['photoGallery','photoGalleryInput']]){
  $(button).onclick=()=>{
    if(photoBusy)return;
    if(button==='photoCamera'&&photoLiveSupported()){photoCameraOpen();return;}
    photoCameraStop();$(input).click();
  };
  $(input).onchange=async e=>{const files=e.target.files;await photoAdd(files||[]);e.target.value='';};
}
$('photoNext').onclick=()=>{if(photoBusy)return;photoCameraStop();question=0;show(3);};

document.querySelectorAll('[data-back]').forEach(b=>{
  if(b.id!=='btnCorrectRegion'){
    b.onclick=()=>show(Number(b.dataset.back));
  }
});

function renderQuestion(){
  guidedSimple=false;
  stopGuidedAudio();
  clearTimeout(questionTimer);
  $('questionCount').textContent='Pregunta '+(question+1)+' de '+questions.length;
  $('questionLabel').textContent=questions[question][0];
  $('answer').value=session.answers[keys[question]]||'';
  syncGuidedControls();
  $('answerError').textContent='';
  $('rhythmHint').hidden=true;
  $('simplify')?.classList.remove('highlight-pulse');
  msg(questions[question][0]);

  questionStartTime=Date.now();
  guidedHelpOffered=false;
  armGuidedHelp();
}

function record(){
  const t=$('answer').value.trim();
  if(!t){
    $('answerError').textContent='Por favor, responde o escribe "no".';
    recordCorrection('Respuesta vacía en pregunta');
    return false;
  }
  session.answers[keys[question]]=t.slice(0,700);
  return true;
}

$('qNext').onclick=()=>{
  if($('qNext').disabled)return;
  if(!record())return;
  clearTimeout(questionTimer);
  const elapsed=(Date.now()-questionStartTime)/1000;
  userProfile.questionTimes.push(elapsed);
  const avg=userProfile.questionTimes.reduce((a,b)=>a+b,0)/userProfile.questionTimes.length;
  userProfile.avgTimePerQuestion=Math.round(avg*10)/10;
  if(elapsed>10||avg>10){
    userProfile.rhythm='pausado';
  }
  saveProfile();
  if(question<3){question++;renderQuestion()}else show(4);
};

$('qBack').onclick=()=>{
  clearTimeout(questionTimer);
  recordCorrection('Retroceso en entrevista guiada');
  if($('answer').value.trim())session.answers[keys[question]]=$('answer').value.trim();
  if(question>0){question--;renderQuestion()}else show(2);
};

$('dictate').onclick=()=>dictate($('answer'),$('dictate'));
$('repeat').onclick=()=>msg(guidedQuestionText(),$('repeat'));
$('simplify').onclick=()=>{
  guidedSimple=true;
  $('questionLabel').textContent=questions[question][1];
  msg(questions[question][1],$('simplify'));
  $('simplify')?.classList.remove('highlight-pulse');
};
function details(root,entries){root.replaceChildren();for(const [key,value] of entries){let dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value||'Sin dato';if(key==='Fotos adjuntas')dd.dataset.photoUi='1';root.append(dt,dd)}}
// PC4-HISTORIAL-RESUMEN-V5
let pc4ReviewRun=0,pc4ReviewPromise=Promise.resolve(),pc4ReviewNarrative=null;
const pc4Consent=document.createElement('label');
pc4Consent.className='pc4-consent';
const pc4ConsentBox=document.createElement('input');pc4ConsentBox.type='checkbox';pc4ConsentBox.id='pc4ClinicalConsent';
pc4Consent.append(pc4ConsentBox,document.createTextNode(' Autorizo el procesamiento del relato ficticio (no incluyas nombres, DNI ni otros identificadores en tus respuestas) por Groq o Gemini para mejorar automáticamente su redacción.'));
$('p3').append(pc4Consent);
function renderReview(){
 const run=++pc4ReviewRun,identity=session,qu=$('language').value==='qu';
 const snapshot=JSON.stringify({region:session.region,answers:session.answers});
 const r=clinicalReview(session.region,session.answers);
 pc4ReviewNarrative=null;session.summary='';$('result').hidden=true;
 const entries=[['Paciente',session.nombre||session.alias],['DNI',session.dni||'—']];
 if(qu){entries.push(['Zona confirmada',session.region],['Molestia',session.answers.motivo],['Inicio',session.answers.inicio],['Intensidad declarada',session.answers.intensidad],['Síntomas adicionales',session.answers.adicionales]);}
 else{entries.push(['Región anatómica seleccionada',r.region],['Localización sintomática referida',r.location||'No precisada'],['Motivo de consulta',r.reason],['Tiempo de evolución',r.onset],['Intensidad referida',r.intensity],['Síntomas asociados',r.associated]);if(r.discordance)entries.push(['Observación clínica',r.discordance]);entries.push(['Resumen clínico',r.summary],['Valoración',r.observation]);}
 entries.push(['Fotos adjuntas',session.images?.length?session.images.length+' foto(s)':'Ninguna']);
 entries.push(['Ritmo de respuesta',userProfile.rhythm==='pausado'?'Pausado (>10s por pregunta)':'Normal (≤10s)'],['Correcciones registradas',String(userProfile.errorCount||0)]);
 details($('review'),entries);
 let correct=$('pc4ReviewCorrect');if(!correct){correct=document.createElement('button');correct.id='pc4ReviewCorrect';correct.type='button';correct.style.marginInlineEnd='12px';$('summarize').before(correct);}
 correct.onclick=()=>{$('result').hidden=true;show(1);};correct.textContent=qu?'Allinchay':'Corregir región o respuestas';
 $('pc4ReviewRefine')?.remove();
 let note=$('pc4ReviewNote');if(!note){note=document.createElement('p');note.id='pc4ReviewNote';note.setAttribute('role','status');$('review').after(note);}
 const current=()=>run===pc4ReviewRun&&identity===session&&snapshot===JSON.stringify({region:session.region,answers:session.answers})&&!$('p4').hidden&&document.body.dataset.screen==='form';
 const b=$('summarize');b.disabled=false;b.removeAttribute('aria-busy');
 note.textContent='';note.hidden=qu;pc4ReviewPromise=Promise.resolve();
 if(qu||!pc4ConsentBox.checked)return;
 note.textContent='Preparando automáticamente la redacción clínica…';b.disabled=true;b.setAttribute('aria-busy','true');
 pc4ReviewPromise=(async()=>{try{
  const payload=JSON.parse(snapshot);const result=await jsonPost('/api/clinical-review-refine',{...payload,consent:true});
  if(!current())return;
  if(result.mode==='local'){note.textContent='Se conserva el resumen clínico local.';return;}
  if(typeof result.summary!=='string'||!result.summary.trim())return;
  pc4ReviewNarrative={snapshot,summary:result.summary,mode:result.mode};
  const row=[...$('review').querySelectorAll('dt')].find(dt=>dt.textContent==='Resumen clínico');
  if(row?.nextElementSibling)row.nextElementSibling.textContent=result.summary;
  note.textContent='Comprueba que el resumen conserva tus respuestas. No constituye diagnóstico.';
 }catch(e){if(current())note.textContent='Se conserva el resumen clínico local.';}
 finally{if(current()){b.disabled=false;b.removeAttribute('aria-busy');}}})();
}

async function api(url,options){const r=await fetch(url,options);let d=await r.json();if(!r.ok)throw Error(d.error||'No fue posible completar la acción');return d}
const jsonPost=(url,data)=>api(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
$('summarize').onclick=async()=>{const b=$('summarize');b.disabled=true;b.classList.add('pc4-working');b.setAttribute('aria-busy','true');try{const d=await jsonPost('/api/llm',{...session,images:undefined,lang:voiceLang(),pc4LocalReview:$('language').value==='es'});if(pc4ReviewNarrative&&pc4ReviewNarrative.snapshot===JSON.stringify({region:session.region,answers:session.answers})&&$('language').value==='es'){d.summary=pc4ReviewNarrative.summary;d.mode=pc4ReviewNarrative.mode;}session.summary=d.summary;session.priority=d.priority;$('summaryText').textContent=d.summary;$('summaryMode').textContent='Procedencia: '+(['gemini','groq'].includes(d.mode)?'LLM remoto':'procesamiento local')+'. '+(d.warning||d.disclaimer||'');$('result').hidden=false;msg('Ya está disponible el resumen del relato ficticio.')}catch(e){alert(e.message)}finally{b.disabled=false;b.classList.remove('pc4-working');b.removeAttribute('aria-busy')}};
$('edit').onclick=()=>{
  recordCorrection('Regreso a editar entrevista desde el resumen');
  question=0;
  $('result').hidden=true;
  show(3);
};
$('send').onclick=async()=>{
  if(!session.summary)return;
  const button=$('send');
  if(button.disabled)return;
  button.disabled=true;
  try{
    const patient=window.triagePatientIdentity?.();if(!patient)throw Error('Registra tus datos para enviar el caso.');session.dni=patient.dni;session.nombre=patient.nombre;session.alias=patient.nombre.slice(0,35);sent=await jsonPost('/api/cases',session);
    localStorage.setItem('triagevoz_ultimo_caso_demo',sent.code);
    localStorage.removeItem('triagevoz_borrador_ficticio');
    $('code').textContent='SALA-'+sent.code;
    $('delivery').textContent='Caso ficticio almacenado en el servidor local.';
    $('receipt').textContent='Triaje registrado correctamente. En espera de respuesta del personal de salud.';
    $('result').hidden=true;show(5);
  }catch(e){
    $('delivery').textContent='Pendiente de envío: '+e.message;
    try{localStorage.setItem('triagevoz_borrador_ficticio',JSON.stringify({...session,images:[]}));}catch{}
    alert('No fue posible guardar el triaje. Se conserva el borrador ficticio en este navegador.');
  }finally{button.disabled=false}
};
async function refresh(){if(!sent)return;try{sent=await api('/api/cases/by-code?code='+encodeURIComponent(sent.code));$('receipt').textContent=sent.replies?.length?'🟢 Atendido: hay una respuesta del personal de salud.':'🟡 Triaje registrado: en espera de respuesta del personal de salud.';$('doctorResponse').replaceChildren();for(const r of sent.replies||[]){const p=document.createElement('p');p.className='confirm';p.textContent=r.author+': '+r.message;$('doctorResponse').append(p)}}catch(e){$('receipt').textContent='No es posible consultar el estado del caso: '+e.message}}
$('refresh').onclick=refresh;$('restart').onclick=()=>{stopGuidedAudio();localStorage.removeItem('triagevoz_ultimo_caso_demo');session={alias:'Paciente de prueba',region:'',answers:{motivo:'',inicio:'',intensidad:'',adicionales:''},summary:'',priority:'',images:[]};sent=null;$('region').value='';$('doctorResponse').replaceChildren();$('result').hidden=true;show(0)};
// PC4-RESET-BORRADOR-LOCAL
window.triageResetPatientDraft=()=>{
  clearTimeout(questionTimer);
  $('restart').click();
  question=0;
  $('alias').value='Paciente de prueba';
  $('answer').value='';
  $('answerError').textContent='';
  $('summaryText').textContent='';
  $('summaryMode').textContent='';
  $('code').textContent='';
  $('delivery').textContent='';
  $('receipt').textContent='';
  $('review').replaceChildren();
  $('vuiInput').value='';
  localStorage.removeItem('triagevoz_borrador_ficticio');
};
// PC4: bandeja médica dividida y detalle de un caso como pantalla independiente.
let doctorCase=null;
let doctorLoadSeq=0;
let doctorBoardSeq=0;
// PC4: alinear Cerrar sesión con Regresar a la bandeja en detalle médico.
function doctorSyncDetailControls(inDetail){
 const logout=document.getElementById('doctorLogout');
 const boardActions=document.querySelector('#doctor .doctor-board-actions');
 const actions=document.querySelector('#doctor .doctor-detail-actions');
 const globalBack=document.getElementById('globalBack');
 if(logout&&boardActions&&actions){
  const target=inDetail?actions:boardActions;
  if(logout.parentElement!==target)target.append(logout);
  logout.classList.toggle('doctor-detail-logout',inDetail);
 }
 if(globalBack&&document.body.dataset.screen==='doctor')globalBack.hidden=Boolean(inDetail);
}

function doctorGoBoard({refresh=true}={}){
 doctorSyncDetailControls(false);
 doctorLoadSeq++;
 doctorCase=null;
 window.currentDoctorCase=null;
 $('doctorDetail').hidden=true;window.triageNarrateScreen?.();
 $('doctorBoard').hidden=false;
 $('caseView').hidden=true;
 $('doctorErr').textContent='';
 $('message').value='';
 $('replyState').textContent='';
 $('replyDraftStatus')?.replaceChildren();
 if(refresh&&!$('doctor').hidden)loadRooms();
 window.scrollTo({top:0,behavior:'instant'});
}
window.triageDoctorDetailIsOpen=()=>!$('doctorDetail').hidden;
window.triageDoctorGoBoard=doctorGoBoard;
window.triageDoctorReset=()=>{doctorBoardSeq++;pc4SearchReset();doctorGoBoard({refresh:false});};
$('doctorDetailBack').onclick=()=>doctorGoBoard();
// PC4: dos botones alineados dentro de Bandeja de casos.
// Reutiliza el flujo existente: volver al inicio invalida la sesión médica.
$('doctorBoardBack').onclick=()=>window.triageNavigate?.('welcome');

function renderDoctorImages(c){
 const n=Math.max(0,Math.min(3,Number(c.imageCount)||0)),box=$('caseImages');
 box.replaceChildren();$('caseImagesSection').hidden=!n;
 for(let i=0;i<n;i++){
  const url='/api/cases/image?code='+encodeURIComponent(c.code)+'&n='+i;
  const a=document.createElement('a'),img=document.createElement('img');
  a.href=url;a.target='_blank';a.rel='noopener';a.setAttribute('aria-label','Abrir foto '+(i+1)+' de '+n+' en tamaño completo');
  img.src=url;img.loading='lazy';img.alt='Foto '+(i+1)+' enviada por el paciente ('+(c.region||'zona no indicada')+')';
  img.onerror=()=>{a.replaceWith(Object.assign(document.createElement('p'),{className:'helper',textContent:'No se pudo cargar la foto '+(i+1)+'.'}))};
  a.append(img);box.append(a);
 }
}
function docRender(c){
 doctorSyncDetailControls(true);
 doctorCase=c;
 window.currentDoctorCase=c;
 const attended=(c.replies||[]).length>0;
 $('doctorBoard').hidden=true;
 $('doctorDetail').hidden=false;window.triageNarrateScreen?.();
 $('caseView').hidden=false;
 $('doctorErr').textContent='';
 $('caseTitle').textContent='Caso SALA-'+c.code+' · '+(c.nombre||c.alias||'Paciente').toLocaleUpperCase('es-PE');
 $('doctorDetailStatus').className='doctor-detail-status '+(attended?'is-attended':'is-pending');
 $('doctorDetailStatus').textContent=attended?'Atendido':'Pendiente de respuesta';
 const answers=c.answers||{};
 details($('caseDetails'),[
  ['Nombre completo',c.nombre||c.alias],
  ['DNI',c.dni||'No registrado (caso histórico)'],
  ['Fecha del triaje',new Date(c.createdAt).toLocaleString('es-PE')],
  ['Zona',c.region],
  ['Relato',answers.motivo],
  ['Inicio',answers.inicio],
  ['Intensidad',answers.intensidad],
  ['Adicionales',answers.adicionales],
  ['Resumen generado',c.summary]
 ]);
 // PC4-FOTOS-V1: galería de fotos del paciente (ruta protegida por la sesión médica).
 renderDoctorImages(c);
 $('doctorReplyCompose').hidden=attended;
 $('message').value='';
 $('replyState').textContent=attended?'Respuesta guardada en la base de datos.':'Revisa el borrador antes de enviarlo.';
 const history=$('replyHistory');history.replaceChildren();
 for(const response of c.replies||[]){
  const item=document.createElement('li');
  const author=document.createElement('strong');author.textContent=response.author||'Personal de salud';
  const message=document.createElement('p');message.textContent=response.message||'';
  item.append(author,message);history.append(item);
 }
 $('replyHistorySection').hidden=!attended;
 window.scrollTo({top:0,behavior:'instant'});
}
function createRoomCard(r,attended){
 const card=document.createElement('button');card.type='button';card.className='room-card doctor-case-card';card.setAttribute('role','listitem');
 const head=document.createElement('div');head.className='room-card-head';
 const alias=document.createElement('span');alias.className='room-alias';alias.textContent=(r.nombre||r.alias||'Paciente').toLocaleUpperCase('es-PE');
 const badge=document.createElement('span');badge.className='room-badge '+(attended?'recibido':'enviado');badge.textContent=attended?'Atendido':'Pendiente de respuesta';
 head.append(alias,badge);
 const details=document.createElement('p');details.className='room-details';details.textContent='Zona: '+(r.region||'No especificada')+' · '+(r.motivo||'').slice(0,85);
 const dni=document.createElement('p');dni.className='room-dni'+(r.dni?'':' room-dni-missing');dni.textContent='DNI: '+(r.dni||'No registrado');
 const code=document.createElement('p');code.className='room-code';code.textContent='SALA-'+r.code;
 const action=document.createElement('span');action.className='doctor-card-action';action.textContent=attended?'Ver respuesta':'Revisar caso';
 card.append(head,details,dni,code,action);
 card.onclick=()=>openDoctorCase(r.code);
 return card;
}

// PC4-BANDEJA-TABLAS-2026: vista tabular con datos reales de casos y respuestas.
const pc4TableLabels={
 es:{name:'Apellidos y nombres',dni:'DNI',triage:'Fecha triaje',code:'Código de atención',reply:'Fecha respuesta',doctor:'Atendido por',open:'Abrir detalle del caso'},
 qu:{name:'Sutikuna, ayllu sutipas',dni:'DNI',triage:'Triaje p’unchaw',code:'Hampina yupay',reply:'Kutichiy p’unchaw',doctor:'Kutichiq hampiq',open:'Casopa willakuyninta qhaway'}
};
function pc4DateTime(value){
 if(!value)return '—';
 const d=new Date(value);
 if(Number.isNaN(d.getTime()))return '—';
 return new Intl.DateTimeFormat('es-PE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
}
// PC4-MEDICO-SIN-SUFIJO-V1: presentación limpia; mantiene el autor original en SQLite.
function pc4DoctorDisplay(author){
 const value=String(author??'').trim();
 return value.replace(/\s*\(\s*asignaci[oó]n\s+hist[oó]rica\s+de\s+demostraci[oó]n\s*\)\s*/gi,'').trim()||'—';
}
// PC4-BANDEJA-CINCO-FILAS-V1
const pc4BoardObservers=new WeakMap();
function pc4LimitBoardRows(container,table){
 const rows=Array.from(table.tBodies[0].rows).slice(0,5);
 const measure=()=>{
  if(!container.isConnected||!table.getBoundingClientRect().height)return;
  if(table.tBodies[0].rows.length<=5){container.style.removeProperty('max-height');return;}
  const last=rows.at(-1).getBoundingClientRect(), first=table.getBoundingClientRect();
  const css=getComputedStyle(container);
  const borders=parseFloat(css.borderTopWidth||0)+parseFloat(css.borderBottomWidth||0);
  const horizontal=Math.max(0,container.offsetHeight-container.clientHeight-borders);
  const next=Math.ceil(last.bottom-first.top+borders+horizontal)+'px';
  if(container.style.maxHeight!==next)container.style.maxHeight=next;
 };
 const observer=new ResizeObserver(measure);
 observer.observe(table.tHead);for(const row of rows)observer.observe(row);
 observer.observe(table);
 pc4BoardObservers.set(container,observer);
 measure();requestAnimationFrame(measure);
}
function pc4ResetBoardViewport(container){
 pc4BoardObservers.get(container)?.disconnect();pc4BoardObservers.delete(container);
 container.style.removeProperty('max-height');container.scrollTop=0;container.scrollLeft=0;
}
function pc4BoardTimestamp(value){const t=Date.parse(value||'');return Number.isFinite(t)?t:0;}
function pc4BoardOrder(a,b,attended){
 const time=r=>pc4BoardTimestamp(attended?(r.replyAt||r.createdAt):r.createdAt);
 return time(b)-time(a)||pc4BoardTimestamp(b.createdAt)-pc4BoardTimestamp(a.createdAt)||String(a.code).localeCompare(String(b.code));
}
function renderCaseTable(container,rooms,attended,mixed=false){
 if(!rooms.length)return;
 const lang=document.body.dataset.uiLanguage==='qu'?'qu':'es';
 const t=pc4TableLabels[lang];
 const table=document.createElement('table');
 table.className='pc4-case-table';
 const caption=document.createElement('caption');
 caption.className='pc4-visually-hidden';
 caption.textContent=mixed?(lang==='qu'?'Maskasqa tarisqakuna':'Resultados de búsqueda'):attended?'Historial de casos atendidos':'Casos pendientes de respuesta';
 table.append(caption);
 const thead=document.createElement('thead');
 const heading=document.createElement('tr');
 const columns=mixed?['name','dni','triage','code','reply','doctor','status']:attended?['name','dni','triage','code','reply','doctor']:['name','dni','triage','code'];
 for(const key of columns){
  const th=document.createElement('th');th.scope='col';th.textContent=key==='status'?(lang==='qu'?'Kaynin':'Estado'):t[key];heading.append(th);
 }
 thead.append(heading);table.append(thead);
 const tbody=document.createElement('tbody');
 for(const r of rooms){
  const tr=document.createElement('tr');tr.className='pc4-case-row';
  const nameCell=document.createElement('td');
  const link=document.createElement('button');
  link.type='button';link.className='pc4-case-open';
  link.textContent=(r.nombre||r.alias||'Paciente').toLocaleUpperCase('es-PE');
  link.setAttribute('aria-label',t.open+': '+link.textContent);
  link.addEventListener('click',()=>openDoctorCase(r.code));
  nameCell.append(link);tr.append(nameCell);
  const values=[r.dni||'—',pc4DateTime(r.createdAt),'SALA-'+r.code];
  if(attended)values.push(pc4DateTime(r.replyAt),pc4DoctorDisplay(r.attendedBy));
  if(mixed)values.push(Number(r.repliesCount)>0?(lang==='qu'?'Kutichisqa':'Atendido'):(lang==='qu'?'Suyachkan':'Pendiente'));
  for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td)}
  tr.addEventListener('click',event=>{if(!event.target.closest('button'))openDoctorCase(r.code)});
  tbody.append(tr);
 }
 table.append(tbody);
 // PC4-RESPONSIVE-V1
 table.setAttribute('role','table');
 for(const row of table.rows){row.setAttribute('role','row');for(const cell of row.cells){cell.setAttribute('role',cell.tagName==='TH'?'columnheader':'cell');if(cell.tagName==='TD')cell.dataset.label=columns[cell.cellIndex]==='status'?(lang==='qu'?'Kaynin':'Estado'):t[columns[cell.cellIndex]];}}
 container.append(table);
 pc4LimitBoardRows(container,table);
}

const pc4FindCases=(()=>{
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().trim().replace(/\s+/g,' ');
const tokens = s => normalize(s).match(/[\p{L}\p{N}]+/gu)||[];
function distance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]!==b[j-1]?1:0));prev=row;}return prev[b.length];}
function nameMatches(name,query){const n=tokens(name), q=tokens(query);return q.length>0&&q.every(a=>n.some(b=>b.includes(a)||(a.length>=4&&Math.abs(a.length-b.length)<=2&&distance(a,b)<=(a.length>=8?2:1))));}
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'});
function day(value){const d=new Date(value||'');if(!Number.isFinite(+d))return '';const p=Object.fromEntries(formatter.formatToParts(d).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;}
function findCases(rooms,f){if(!['triage','reply'].includes(f.dateKind)||!f.from||!f.to||f.from>f.to)return [];const q=normalize(f.query),type=f.type||'all';if(f.from&&f.to&&f.from>f.to)throw Error('date');return rooms.filter(r=>{const attended=Number(r.repliesCount)>0;if(f.dateKind==='reply'&&!attended)return false;if(f.status==='attended'&&!attended||f.status==='pending'&&attended)return false;const date=day(f.dateKind==='reply'?r.replyAt:r.createdAt);if(f.dateKind!=='none'&&(f.from||f.to)&&(!date||(f.from&&date<f.from)||(f.to&&date>f.to)))return false;if(!q)return true;const code=normalize(r.code).replace(/^SALA[-\s]*/,'');const term=q.replace(/^SALA[-\s]*/,'');const byCode=!!term&&code.includes(term);const byDni=/^\d{1,8}$/.test(q)&&String(r.dni||'').includes(q);const byName=nameMatches(r.nombre||r.alias,q);return type==='dni'?byDni:type==='code'?byCode:type==='name'?byName:byCode||byDni||byName;}).sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||String(a.code).localeCompare(String(b.code)));}

return findCases;
})();
// PC4-BUSCADOR-MEDICO-V1
const pc4SearchWords={es:['Búsqueda de consultas','Busca por DNI, código de atención, nombres o fechas. Puedes combinar filtros.','Buscar por','Todos los campos','DNI','Código de atención','Nombres y apellidos','Texto de búsqueda','Fecha de','Triaje','Respuesta','Desde','Hasta','Estado','Todos','Atendido','Pendiente','Buscar','Limpiar','Resultados de búsqueda','No se encontraron coincidencias.','La fecha inicial no puede superar la final.','Introduce un criterio de búsqueda o selecciona un filtro.','← Regresar','Cerrar sesión','coincidencias','Sin filtro de fecha'],qu:['Triajekunata maskay','DNI, yupay, suti utaq p’unchawwan maskay.','Maskana','Llapan','DNI','Hampina yupay','Sutikuna, ayllu sutipas','Maskana qillqa','P’unchaw','Triaje','Kutichiy','Qallariy','Tukuy','Kaynin','Llapan','Kutichisqa','Suyachkan','Maskay','Pichay','Maskasqa tarisqakuna','Manam tarisqachu.','Qallariy p’unchawqa manam tukuy p’unchawmanta aswan hatun kanmanchu.','Huk maskanata akllay.','← Kutiy','Llamkayta wisq’ay','tarisqakuna','Mana p’unchaw akllasqa']};
let pc4SearchRooms=[],pc4SearchFilter=null,pc4SearchSignature='',pc4SearchUI=null;
function pc4SearchReset(){pc4SearchRooms=[];pc4SearchFilter=null;pc4SearchSignature='';if(pc4SearchUI){pc4SearchUI.form.reset();pc4SearchUI.syncDates?.('reset');pc4ResetBoardViewport(pc4SearchUI.results);pc4SearchUI.results.replaceChildren();pc4SearchUI.status.textContent='';pc4SearchUI.results.hidden=true;}}
function pc4SearchMount(){if(pc4SearchUI)return pc4SearchUI;const pending=$('roomList').closest('.doctor-bucket');const section=document.createElement('section');section.id='pc4DoctorSearch';section.className='doctor-bucket pc4-doctor-search';const form=document.createElement('form');form.className='pc4-search-form';const heading=document.createElement('h2');heading.id='pc4SearchHeading';section.setAttribute('aria-labelledby',heading.id);const help=document.createElement('p');help.className='pc4-search-help';const trans=[];const bind=(el,i)=>{trans.push([el,i]);return el;};bind(heading,0);bind(help,1);section.append(heading,help,form);
const grid=document.createElement('div');grid.className='pc4-search-grid';form.append(grid);
const field=(id,label,options,type='text')=>{const wrapper=document.createElement('label');const span=bind(document.createElement('span'),label);const el=document.createElement(options?'select':'input');el.id='pc4Search'+id;el.name=id;if(options){for(const [value,index] of options){const opt=document.createElement('option');opt.value=value;bind(opt,index);el.append(opt);}}else el.type=type;wrapper.append(span,el);grid.append(wrapper);return el;};
const type=field('type',2,[['all',3],['dni',4],['code',5],['name',6]]),query=field('query',7),dateKind=field('dateKind',8,[['triage',9],['reply',10]]),from=field('from',11,null,'date'),to=field('to',12,null,'date'),statusFilter=field('status',13,[['all',14],['attended',15],['pending',16]]);query.maxLength=120;query.autocomplete='off';
// PC4-BUSCADOR-MEDICO-V2: agrupar criterio y texto, tipo de fecha y estado, desde y hasta.
 grid.append(dateKind.parentElement,statusFilter.parentElement,from.parentElement,to.parentElement);
const actions=document.createElement('div');actions.className='pc4-search-actions';const submit=bind(document.createElement('button'),17);submit.type='submit';submit.className='primary';const clear=bind(document.createElement('button'),18);clear.type='button';actions.append(submit,clear);form.append(actions);
const resultHeading=bind(document.createElement('h3'),19);const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');const results=document.createElement('div');results.id='pc4DoctorSearchResults';results.className='pc4-search-results';results.hidden=true;section.append(resultHeading,status,results);pending.after(section);
const nav=document.createElement('div');nav.className='doctor-board-actions pc4-search-bottom';const back=bind(document.createElement('button'),23);back.type='button';const logout=bind(document.createElement('button'),24);logout.type='button';back.onclick=()=>{$('doctorBoardBack').click()};logout.onclick=()=>{$('doctorLogout')?.click()};nav.append(back,logout);section.after(nav);
const translate=()=>{const lang=document.body.dataset.uiLanguage==='qu'?'qu':'es';const words=pc4SearchWords[lang];for(const [el,i] of trans)if(el.textContent!==words[i])el.textContent=words[i];return words;};
// PC4-BUSCADOR-MEDICO-V3: fecha opcional y combinaciones compatibles.
const pendingOption=statusFilter.querySelector('option[value="pending"]');
const dateNotice=document.createElement('p');dateNotice.setAttribute('role','status');dateNotice.style.margin='8px 0';dateNotice.style.fontSize='.9em';grid.after(dateNotice);
function syncDates(source){
 if(dateKind.value==='reply'&&statusFilter.value==='pending'){
  if(source==='status')dateKind.value='triage';else statusFilter.value='attended';
 }
 const reply=dateKind.value==='reply';
 if(reply&&statusFilter.value!=='attended')statusFilter.value='attended';
 pendingOption.disabled=reply;
 // PC4-BUSCADOR-MEDICO-V4: rango obligatorio, sin búsqueda global.
 from.disabled=to.disabled=false;from.required=to.required=true;
 submit.disabled=!from.value||!to.value||from.value>to.value;
 const qu=document.body.dataset.uiLanguage==='qu';
 dateNotice.textContent=(qu?'Qallariy, tukuy p’unchawta churay.':'Selecciona Desde y Hasta para habilitar la búsqueda.')+(reply?(qu?' Kutichisqa triajekunalla.':' La fecha de respuesta solo corresponde a casos atendidos.'):'');
}
pc4SearchUI={form,results,status,translate,syncDates};translate();syncDates('reset');
const runSearch=()=>{syncDates('submit');const f={type:type.value,query:query.value.trim(),dateKind:dateKind.value,from:from.value,to:to.value,status:statusFilter.value};const w=translate();if(f.from&&f.to&&f.from>f.to){pc4SearchFilter=null;pc4ResetBoardViewport(results);results.replaceChildren();results.hidden=true;status.textContent=w[21];return;}if(!f.from||!f.to||!['triage','reply'].includes(f.dateKind)){pc4SearchFilter=null;pc4ResetBoardViewport(results);results.replaceChildren();results.hidden=true;status.textContent=document.body.dataset.uiLanguage==='qu'?'Qallariy, tukuy p’unchawta churay.':'Debes ingresar ambas fechas: Desde y Hasta.';return;}pc4SearchFilter=f;pc4SearchSignature='';pc4SearchRender();};
form.onsubmit=e=>{e.preventDefault();runSearch();};
// Los filtros seleccionados se aplican inmediatamente tras la primera búsqueda.
function invalidateSearch(){pc4SearchFilter=null;pc4SearchSignature='';pc4ResetBoardViewport(results);results.replaceChildren();results.hidden=true;status.textContent='';}
for(const field of [type,dateKind,from,to,statusFilter])field.addEventListener('change',()=>{invalidateSearch();syncDates(field===statusFilter?'status':'change');});
for(const field of [from,to])field.addEventListener('input',()=>{invalidateSearch();syncDates('change');});
query.addEventListener('input',invalidateSearch);

clear.onclick=()=>{const rooms=pc4SearchRooms;pc4SearchReset();pc4SearchRooms=rooms;query.focus();};return pc4SearchUI;}
function pc4SearchRender(){const ui=pc4SearchMount(),w=ui.translate();if(!pc4SearchFilter)return;const rows=pc4FindCases(pc4SearchRooms,pc4SearchFilter);const signature=JSON.stringify([document.body.dataset.uiLanguage,rows]);if(signature===pc4SearchSignature)return;pc4SearchSignature=signature;pc4ResetBoardViewport(ui.results);ui.results.replaceChildren();ui.results.hidden=!rows.length;ui.status.textContent=rows.length?`${rows.length} ${w[25]}`:w[20];if(rows.length)renderCaseTable(ui.results,rows,true,true);}

async function loadRooms(){
 const requestId=++doctorBoardSeq;
 if($('doctor').hidden)return;
 try{
  const rooms=await api('/api/rooms',{cache:'no-store'});
  if(requestId!==doctorBoardSeq||$('doctor').hidden)return;
  pc4SearchRooms=rooms;pc4SearchRender();
  const attendedList=$('answeredRoomList'),pendingList=$('roomList');
  pc4ResetBoardViewport(attendedList);pc4ResetBoardViewport(pendingList);
  attendedList.replaceChildren();pendingList.replaceChildren();
  const attended=rooms.filter(r=>Number(r.repliesCount)>0).sort((a,b)=>pc4BoardOrder(a,b,true));
  const pending=rooms.filter(r=>Number(r.repliesCount)===0).sort((a,b)=>pc4BoardOrder(a,b,false));
  $('doctorAttendedCount').textContent=String(attended.length);
  $('doctorPendingCount').textContent=String(pending.length);
  renderCaseTable(attendedList,attended,true);
  renderCaseTable(pendingList,pending,false);
  if(!attended.length){const empty=document.createElement('p');empty.className='doctor-empty';empty.textContent='Aún no hay triajes atendidos.';attendedList.append(empty)}
  if(!pending.length){const empty=document.createElement('p');empty.className='doctor-empty';empty.textContent='No hay triajes pendientes.';pendingList.append(empty)}
 }catch(e){
  if(requestId===doctorBoardSeq&&!$('doctor').hidden)$('doctorErr').textContent='No se pudo actualizar la bandeja: '+e.message;
 }
}
async function openDoctorCase(code){
 const requestId=++doctorLoadSeq;
 $('doctorErr').textContent='';
 try{
  const c=await api('/api/cases/by-code?code='+encodeURIComponent(code),{cache:'no-store'});
  if(requestId!==doctorLoadSeq||$('doctor').hidden||document.body.dataset.screen!=='doctor')return;
  docRender(c);
 }catch(e){if(requestId===doctorLoadSeq)$('doctorErr').textContent='No se pudo abrir el caso: '+e.message}
}
$('refreshRooms').onclick=()=>loadRooms();
// Compatibilidad de búsqueda por código: permanece oculta en la bandeja visual.
$('lookup').onclick=()=>openDoctorCase($('lookupCode').value.trim());
$('reply').onclick=async()=>{
 if(!doctorCase||doctorCase.replies?.length)return;
 const response=$('message').value.trim();
 if(!response){$('replyState').textContent='Revisa y escribe una respuesta antes de enviarla.';return}
 const code=doctorCase.code;
 const button=$('reply');button.disabled=true;
 $('replyState').textContent='Guardando respuesta…';
 try{
  const saved=await jsonPost('/api/cases/reply',{code,message:response});
  if(!(saved.replies||[]).length)throw Error('El servidor no confirmó el registro de la respuesta.');
  // Solo se cambia el estado cuando la escritura en SQLite ha finalizado con éxito.
  doctorGoBoard({refresh:false});
  $('doctorErr').textContent='Respuesta guardada. El caso ahora está en Casos atendidos.';
  await loadRooms();
 }catch(e){
  if(!$('doctorDetail').hidden&&doctorCase?.code===code)$('replyState').textContent='No se guardó la respuesta: '+e.message;
 }finally{button.disabled=false}
};
// PC4: no recuperar automáticamente casos de un paciente anterior al recargar.
// El historial se consulta expresamente desde Revisión de diagnóstico introduciendo su DNI.
if('serviceWorker'in navigator){navigator.serviceWorker.register('/sw.js').catch(()=>{})}
// El motor conversacional único puede completar el formulario PC2 sin abrir otra página.
window.triageVozApply=(slots,selectedRegion='')=>{
  if(!slots||typeof slots!=='object')return;
  for(const key of keys)if(typeof slots[key]==='string')session.answers[key]=slots[key].slice(0,700);
  const patient=window.triagePatientIdentity?.();
  if(patient){session.alias=patient.nombre.slice(0,35);session.dni=patient.dni;session.nombre=patient.nombre;}
  const motivo=(slots.motivo||'').toLowerCase();
  let zone='';
  if(/cabeza|uma/.test(motivo))zone='Cabeza';
  else if(/pecho|torax|tórax/.test(motivo))zone='Tórax';
  else if(/abdomen|vientre|barriga/.test(motivo))zone='Abdomen';
  else if(/espalda/.test(motivo))zone='Espalda alta';
  zone=selectedRegion||zone;
  if(zone){$('region').value=zone;session.region=zone;paintZone()}
  show(1);
  $('zoneHint').textContent=zone?'Zona sugerida: '+zone+'. Confírmala o corrígela.':'Selecciona la zona corporal y confirma para continuar.';
};
import './vui.js';
import './navigation.js';
import('./i18n.js').catch(error=>console.error('Error del selector de idioma:',error));
// Actualización colaborativa entre dos navegadores/sesiones de demostración.
setInterval(()=>{if(!$('doctor').hidden)loadRooms();if(sent&&!$('patient').hidden)refresh()},6000);

// PC4-FOTOS-I18N-V1
