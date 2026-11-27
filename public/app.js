// PC4-MAYUSCULAS-PACIENTE-V1: normalización visual de pacientes
const $=id=>document.getElementById(id);
const keys=['motivo','inicio','intensidad','adicionales'];
const questions=[
['¿Qué molestia sientes?','Cuéntanos qué sientes, con tus propias palabras.'],
['¿Cuándo comenzó la molestia?','¿Hace cuánto tiempo empezó?'],
['¿Qué intensidad tiene la molestia?','¿Es leve, moderada o muy fuerte? Es una percepción personal.'],
['¿Notas alguna otra molestia?','¿Hay algo más que quieras contar? Si no, escribe "no".']];
let session={alias:'Paciente de prueba',region:'',answers:{motivo:'',inicio:'',intensidad:'',adicionales:''},summary:'',priority:''},question=0,step=0,sent=null;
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

function msg(s){
  if(userProfile.speak&&'speechSynthesis'in window){
    speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(s);
    u.lang='es-PE';
    // Adaptación del ritmo de habla: si el ritmo detectado es pausado (>10s), hablar más lento
    u.rate=userProfile.rhythm==='pausado'?0.82:1.0;
    speechSynthesis.speak(u);
  }
}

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
    $('questionLabel').textContent=questions[question][1];
    msg(questions[question][1]);
  }
  $('adaptiveBanner').hidden=true;
};
$('actDismiss').onclick=()=>{
  $('adaptiveBanner').hidden=true;
};

let questionStartTime=0,questionTimer=null;

function show(n){
  if(n!==3)clearTimeout(questionTimer);
  step=n;
  for(let i=0;i<6;i++)$('p'+i).hidden=i!==n;
  $('stage').textContent=n===5?'Estado de envío':('Paso '+(Math.min(n+1,5))+' de 5');
  if(n===3)renderQuestion();
  if(n===4)renderReview();
}
function showTab(which){for(const id of ['patient','doctor']){$(id).hidden=id!==which;$(id+'Tab').classList.toggle('active',id===which)}if(which==='doctor')loadRooms()}
function patientTab(active){showTab(active?'patient':'doctor')}
// Los botones heredados se mantienen como referencias internas, sin navegación de roles.
// navigation.js gestiona todas las pantallas exclusivamente desde la bienvenida.
zones.forEach(z=>{const b=document.createElement('button');b.type='button';b.textContent=z;b.onclick=()=>{$('region').value=z;session.region=z;paintZone();msg('Seleccionaste '+z)};$('zones').append(b)});
function paintZone(){
const region=$('region').value.trim();
$('zoneHint').textContent=region?'Región declarada: '+region:'Falta seleccionar una región.';
const lower=region.toLowerCase();
const isBackKeyword=lower.includes('espalda')||lower.includes('lumbar')||lower.includes('nuca')||lower.includes('glúteo')||lower.includes('gluteo')||lower.includes('cintura')||lower.includes('omoplato');
const isFrontKeyword=lower.includes('tórax')||lower.includes('torax')||lower.includes('pecho')||lower.includes('abdomen')||lower.includes('vientre')||lower.includes('barriga');
if(isBackKeyword&&currentView!=='back')switchView('back',true);
else if(isFrontKeyword&&currentView!=='front')switchView('front',true);
Array.from($('zones').children).forEach(b=>{
const bLower=b.textContent.toLowerCase();
const isSel=(bLower===lower)||(lower==='espalda'&&bLower.includes('espalda'));
b.classList.toggle('selected',isSel);
});
document.querySelectorAll('.body-part').forEach(p=>{
const pZone=(p.dataset.zone||'').toLowerCase();
const isSel=(pZone===lower)||(lower==='espalda'&&pZone.includes('espalda'));
p.classList.toggle('selected',isSel);
});
}
$('region').oninput=paintZone;
document.querySelectorAll('.body-part').forEach(part=>{
const select=()=>{const z=part.dataset.zone;if(!z)return;$('region').value=z;session.region=z;paintZone();msg('Seleccionaste '+z)};
part.onclick=select;
part.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}};
});
function dictate(target){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){alert('Este navegador no dispone de dictado. Puedes escribir sin perder información.');return;}
  let r=new SR();
  r.lang='es-PE';
  r.interimResults=false;
  r.onresult=e=>{
    const transcript=Array.from(e.results).filter(res=>res.isFinal).map(res=>res[0].transcript).join(' ').trim();
    if(!transcript)return;
    target.value=[target.value.trim(),transcript].filter(Boolean).join(' ');
    target.dispatchEvent(new Event('input'));
  };
  r.onerror=()=>{
    recordCorrection('Dictado por voz con error o cancelado');
    alert('El dictado no fue reconocido. Puedes continuar por escrito.');
  };
  try{r.start()}catch{alert('No fue posible iniciar el micrófono. Usa el teclado.')}
}
document.querySelectorAll('[data-saytarget]').forEach(b=>b.onclick=()=>dictate($(b.dataset.saytarget)));
$('begin').onclick=()=>{const patient=window.triagePatientIdentity?.();if(!patient){alert('Primero registra tu DNI y nombre.');window.triageNavigate?.('identity');return;}session.alias=patient.nombre.slice(0,35);session.dni=patient.dni;session.nombre=patient.nombre;show(1);msg('Puedes tocar o escribir dónde sientes la molestia.')};
$('zoneNext').onclick=()=>{
  session.region=$('region').value.trim().slice(0,90);
  if(!session.region){
    $('zoneHint').textContent='Indica una zona antes de continuar.';
    recordCorrection('Avanzar sin zona seleccionada');
    return;
  }
  $('confirmRegion').textContent=session.region;
  show(2);
  msg('Has señalado '+session.region+'. ¿Es correcto?');
};
$('regionOk').onclick=()=>{question=0;show(3)};

$('btnCorrectRegion').onclick=()=>{
  recordCorrection('Corrección de región anatómica');
  show(1);
};

document.querySelectorAll('[data-back]').forEach(b=>{
  if(b.id!=='btnCorrectRegion'){
    b.onclick=()=>show(Number(b.dataset.back));
  }
});

function renderQuestion(){
  clearTimeout(questionTimer);
  $('questionCount').textContent='Pregunta '+(question+1)+' de '+questions.length;
  $('questionLabel').textContent=questions[question][0];
  $('answer').value=session.answers[keys[question]]||'';
  $('answerError').textContent='';
  $('rhythmHint').hidden=true;
  $('simplify')?.classList.remove('highlight-pulse');
  msg(questions[question][0]);

  questionStartTime=Date.now();
  // Temporizador de 10 segundos: ritmo pausado detectado si se superan los 10s
  questionTimer=setTimeout(()=>{
    userProfile.rhythm='pausado';
    saveProfile();
    const hint=$('rhythmHint');
    if(hint){
      hint.hidden=false;
      hint.textContent='💡 Has demorado más de 10 segundos. Si lo deseas, pulsa "Explicar más fácil" o usa el micrófono con calma.';
    }
    $('simplify')?.classList.add('highlight-pulse');
    if(userProfile.speak){
      msg('Tómate el tiempo que necesites. Si lo deseas, pulsa explicar más fácil.');
    }
  },10000);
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

$('dictate').onclick=()=>dictate($('answer'));
$('repeat').onclick=()=>msg(questions[question][0]);
$('simplify').onclick=()=>{
  $('questionLabel').textContent=questions[question][1];
  msg(questions[question][1]);
  $('simplify')?.classList.remove('highlight-pulse');
};
function details(root,entries){root.replaceChildren();for(const [key,value] of entries){let dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value||'Sin dato';root.append(dt,dd)}}
function renderReview(){details($('review'),[['Paciente',session.nombre||session.alias],['DNI',session.dni||'—'],['Zona confirmada',session.region],['Molestia',session.answers.motivo],['Inicio',session.answers.inicio],['Intensidad declarada',session.answers.intensidad],['Síntomas adicionales',session.answers.adicionales],['Ritmo de respuesta',userProfile.rhythm==='pausado'?'Pausado (>10s por pregunta)':'Normal (≤10s)'],['Correcciones registradas',userProfile.errorCount]])}
async function api(url,options){const r=await fetch(url,options);let d=await r.json();if(!r.ok)throw Error(d.error||'No fue posible completar la acción');return d}
const jsonPost=(url,data)=>api(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
$('summarize').onclick=async()=>{const b=$('summarize');b.disabled=true;try{const d=await jsonPost('/api/llm',session);session.summary=d.summary;session.priority=d.priority;$('summaryText').textContent=d.summary;$('summaryMode').textContent='Procedencia: '+(d.mode==='gemini'?'LLM remoto':'simulación local')+'. '+(d.warning||d.disclaimer||'');$('result').hidden=false;msg('Ya está disponible el resumen del relato ficticio.')}catch(e){alert(e.message)}finally{b.disabled=false}};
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
    localStorage.setItem('triagevoz_borrador_ficticio',JSON.stringify(session));
    alert('No fue posible guardar el triaje. Se conserva el borrador ficticio en este navegador.');
  }finally{button.disabled=false}
};
async function refresh(){if(!sent)return;try{sent=await api('/api/cases/by-code?code='+encodeURIComponent(sent.code));$('receipt').textContent=sent.replies?.length?'🟢 Atendido: hay una respuesta del personal de salud.':'🟡 Triaje registrado: en espera de respuesta del personal de salud.';$('doctorResponse').replaceChildren();for(const r of sent.replies||[]){const p=document.createElement('p');p.className='confirm';p.textContent=r.author+': '+r.message;$('doctorResponse').append(p)}}catch(e){$('receipt').textContent='No es posible consultar el estado del caso: '+e.message}}
$('refresh').onclick=refresh;$('restart').onclick=()=>{localStorage.removeItem('triagevoz_ultimo_caso_demo');session={alias:'Paciente de prueba',region:'',answers:{motivo:'',inicio:'',intensidad:'',adicionales:''},summary:'',priority:''};sent=null;$('region').value='';$('doctorResponse').replaceChildren();$('result').hidden=true;show(0)};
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
 $('doctorDetail').hidden=true;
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
window.triageDoctorReset=()=>doctorGoBoard({refresh:false});
$('doctorDetailBack').onclick=()=>doctorGoBoard();
// PC4: dos botones alineados dentro de Bandeja de casos.
// Reutiliza el flujo existente: volver al inicio invalida la sesión médica.
$('doctorBoardBack').onclick=()=>window.triageNavigate?.('welcome');

function docRender(c){
 doctorSyncDetailControls(true);
 doctorCase=c;
 window.currentDoctorCase=c;
 const attended=(c.replies||[]).length>0;
 $('doctorBoard').hidden=true;
 $('doctorDetail').hidden=false;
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
function renderCaseTable(container,rooms,attended){
 if(!rooms.length)return;
 const lang=document.body.dataset.uiLanguage==='qu'?'qu':'es';
 const t=pc4TableLabels[lang];
 const table=document.createElement('table');
 table.className='pc4-case-table';
 const caption=document.createElement('caption');
 caption.className='pc4-visually-hidden';
 caption.textContent=attended?'Historial de casos atendidos':'Casos pendientes de respuesta';
 table.append(caption);
 const thead=document.createElement('thead');
 const heading=document.createElement('tr');
 const columns=attended?['name','dni','triage','code','reply','doctor']:['name','dni','triage','code'];
 for(const key of columns){
  const th=document.createElement('th');th.scope='col';th.textContent=t[key];heading.append(th);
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
  for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td)}
  tr.addEventListener('click',event=>{if(!event.target.closest('button'))openDoctorCase(r.code)});
  tbody.append(tr);
 }
 table.append(tbody);
 container.append(table);
}

async function loadRooms(){
 const requestId=++doctorBoardSeq;
 if($('doctor').hidden)return;
 try{
  const rooms=await api('/api/rooms',{cache:'no-store'});
  if(requestId!==doctorBoardSeq||$('doctor').hidden)return;
  const attendedList=$('answeredRoomList'),pendingList=$('roomList');
  attendedList.replaceChildren();pendingList.replaceChildren();
  const attended=rooms.filter(r=>Number(r.repliesCount)>0);
  const pending=rooms.filter(r=>Number(r.repliesCount)===0);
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
