// Navegación PC4: cada ingreso a revisión reinicia la consulta y cada acceso médico exige login.
import {mountPersonalityPanel} from './personality-ui.js';
import {mountPatientNameAutocomplete} from './name-autocomplete.js'; // PC4-AUTOCOMPLETADO-DNI-MAYUSCULAS-V1
const get=id=>document.getElementById(id);
// PC4-MAYUSCULAS-PACIENTE-V1: mayúsculas inmediatas en entradas escritas por el paciente.
// No cambia contraseñas, códigos, DNI, respuestas del médico ni transcripciones de audio.
for(const id of ['patientFullName','alias','answer','vuiInput']){
 const field=document.getElementById(id);
 if(!field)continue;
 field.setAttribute('autocapitalize','characters');
 field.addEventListener('input',event=>{
  if(event.isComposing || field.readOnly)return;
  const original=field.value;
  const upper=original.toLocaleUpperCase('es-PE');
  if(original===upper)return;
  const start=field.selectionStart,end=field.selectionEnd;
  field.value=upper;
  try{field.setSelectionRange(start,end)}catch{}
 },{capture:true});
}

const main=document.querySelector('main');
const home=document.createElement('section');home.id='welcome';home.className='entry-page';
home.innerHTML=`<div class="entry-symbol" aria-hidden="true">✚</div><p class="eyebrow">UNI · CC451 · PC4</p><h1>TriageVoz Rural</h1><div class="home-language-box"><div class="home-language-icon" aria-hidden="true"><img src="/icono-idiomas-aq.png" alt="" width="58" height="58" loading="eager" decoding="async"></div><label for="homeLanguage">Seleccione el idioma</label><select id="homeLanguage" aria-label="Seleccione el idioma"><option value="es">Español</option><option value="qu">Quechua</option></select></div><div class="home-accessibility" role="group" aria-label="Opciones de accesibilidad"><label class="home-accessibility-option" for="homeContrast"><input id="homeContrast" type="checkbox"> <span>Alto contraste</span></label><label class="home-accessibility-option" for="homeLarge"><input id="homeLarge" type="checkbox"> <span>Texto grande</span></label></div><p class="entry-description">Registra las molestias mediante voz, texto o selección corporal. El profesional de salud revisa el caso.</p><div class="entry-actions"><button id="entryPatient" type="button">Soy paciente</button><button id="entryDoctor" type="button">Personal de salud</button></div><button id="entryReview" type="button" class="entry-review">Revisión de diagnóstico · Consultar mis triajes</button>`;
const identity=document.createElement('section');identity.id='patientIdentity';identity.className='entry-page';
identity.innerHTML=`<p class="eyebrow">IDENTIFICACIÓN DEL PACIENTE</p><h1>Antes de comenzar el triaje</h1><p>Ingrese datos del paciente que pasara Triaje</p><form id="patientIdForm" class="identity-form"><label for="patientDni">DNI (8 dígitos)<input id="patientDni" inputmode="numeric" maxlength="8" pattern="[0-9]{8}" autocomplete="off" required placeholder="Ejemplo: 12345678"></label><div class="patient-name-autocomplete"><label for="patientFullName">Nombre completo<input id="patientFullName" maxlength="100" autocomplete="off" required placeholder="Nombres y apellidos" autocapitalize="characters" spellcheck="false" aria-autocomplete="list" aria-controls="patientNameSuggestions" aria-expanded="false"></label><div id="patientNameSuggestions" class="patient-name-suggestions" role="listbox" aria-label="Nombres registrados para este DNI" hidden></div></div><p id="patientIdError" class="form-error" role="alert"></p><button type="submit" class="primary">Continuar al triaje</button></form>`;
const choice=document.createElement('section');choice.id='patientOptions';choice.className='entry-page';
choice.innerHTML=`<p class="eyebrow">PASO 1 · PREFERENCIAS</p><h1>¿Cómo deseas comunicarte?</h1><p>Elige el idioma y las ayudas que necesites.</p><div class="choice-settings"><label>Idioma <select id="choiceLanguage"><option value="es">Español</option><option value="qu">Quechua sureño (experimental)</option></select></label><label><input type="checkbox" id="choiceContrast"> Alto contraste</label><label><input type="checkbox" id="choiceLarge"> Texto grande</label><label><input type="checkbox" id="choiceSpeak"> Lectura por voz</label></div><div class="mode-choices"><button id="chooseVoice" type="button"><span class="mode-icon">🎙</span><strong>Asistente de voz</strong><small>Habla y observa la zona del cuerpo en una silueta</small></button><button id="chooseForm" type="button"><span class="mode-icon">👤</span><strong>Formulario táctil</strong><small>Selecciona zonas y responde paso a paso</small></button></div><p class="helper">El modo quechua requiere pruebas de voz; siempre puedes responder por escrito.</p>`;
const doctorLogin=document.createElement('section');doctorLogin.id='doctorLogin';doctorLogin.className='entry-page';
doctorLogin.innerHTML=`<p class="eyebrow">ACCESO DEL PERSONAL DE SALUD</p><h1>Iniciar sesión</h1><p>Selecciona personal que atenderá.</p><form id="doctorLoginForm" class="identity-form" autocomplete="off"><label for="doctorSelect">Profesional de salud<select id="doctorSelect" required><option value="">Cargando profesionales…</option></select></label><label for="doctorPassword">Contraseña<input type="password" id="doctorPassword" required autocomplete="off" placeholder="Contraseña"></label><p id="doctorLoginError" class="form-error" role="alert"></p><button type="submit" class="primary">Ingresar a bandeja de casos</button></form>`;
const review=document.createElement('section');review.id='caseReview';review.className='entry-page';
review.innerHTML=`<p class="eyebrow">HISTORIAL DE PRE-TRIAJE</p><h1>Revisión de diagnóstico</h1><p>Ingresa el DNI usado al registrar tus triajes para consultar sus estados y respuestas.</p><form id="reviewForm" class="identity-form"><label for="reviewDni">DNI (8 dígitos)<input id="reviewDni" maxlength="8" inputmode="numeric" pattern="[0-9]{8}" placeholder="Ingres DNI" autocomplete="off" required></label><button type="submit" id="reviewSearch" class="primary">Consultar triajes</button></form><p id="reviewStatus" role="status" aria-live="polite"></p><div id="reviewList" class="review-list" aria-live="polite"></div>`;
main.prepend(review);main.prepend(doctorLogin);main.prepend(choice);main.prepend(identity);main.prepend(home);
mountPatientNameAutocomplete();
const back=document.createElement('button');back.id='globalBack';back.type='button';back.className='global-back';back.textContent='← Regresar';main.prepend(back);
const caseFinish=document.createElement('button');caseFinish.id='caseFinish';caseFinish.type='button';caseFinish.className='case-finish';caseFinish.textContent='Culminar triaje';
get('p5').append(caseFinish);
// PC4-CANCELAR-TRIAJE-LOCAL
// Los pacientes pueden descartar el triaje sin crear un registro en SQLite.
function crearBotonCancelar(id,container){
 const boton=document.createElement('button');
 boton.id=id;boton.type='button';boton.className='triage-cancel';
 boton.textContent='Cancelar triaje';boton.addEventListener('click',cancelarTriaje);
 container.append(boton);return boton;
}
const cancelarIdentidad=crearBotonCancelar('cancelarIdentidad',identity);
const cancelarOpciones=crearBotonCancelar('cancelarOpciones',choice);
const cancelarPaciente=crearBotonCancelar('cancelarPaciente',get('patient'));
function sincronizarCancelacion(pantalla=page){
 const enviadoEnFormulario=pantalla==='form' && !get('p5').hidden;
 const enviadoPorVoz=pantalla==='voice' && document.querySelector('.voice-receipt')?.hidden===false;
 cancelarPaciente.hidden=!['form','voice'].includes(pantalla)||enviadoEnFormulario||enviadoPorVoz;
}
window.triageSyncPatientCancel=sincronizarCancelacion;
async function cancelarTriaje(){
 if(!['identity','options','form','voice'].includes(page))return;
 if(page==='form'&&!get('p5').hidden)return; // un triaje enviado no se borra
 if(page==='voice'&&window.triageVoiceCanCancel?.()===false){
  alert('La entrevista está procesando una respuesta. Finaliza esa operación antes de cancelar.');return;
 }
 if(!(await (window.triageConfirm?.('¿Cancelar este triaje? Se descartarán el DNI, nombre, respuestas y borradores no enviados.') ?? Promise.resolve(window.confirm('¿Cancelar este triaje? Se descartarán el DNI, nombre, respuestas y borradores no enviados.')))))return;
 window.triageVoiceReset?.();
 window.triageResetPatientDraft?.();
 get('patientIdForm').reset();
 get('patientIdError').textContent='';
 patientIdentity=null;
 localStorage.removeItem('triagevoz_borrador_ficticio');
 render('welcome');
}

caseFinish.onclick=()=>{get('restart').click();render('welcome')};
let page='welcome';
let patientIdentity=null;
let reviewRequestId=0;
let reviewController=null;
let doctorNavigationId=0;
let doctorExitPromise=Promise.resolve();
window.triagePatientIdentity=()=>patientIdentity?{...patientIdentity}:null;

function resetReview(){
 reviewRequestId++;
 reviewController?.abort();
 reviewController=null;
 get('reviewForm').reset();
 get('reviewDni').value='';
 get('reviewStatus').textContent='';
 get('reviewList').replaceChildren();
}
function clearDoctorView(){
 window.triageDoctorReset?.();
 get('doctorLoginForm').reset();
 get('doctorSelect').replaceChildren(new Option('Selecciona un profesional',''));
 get('doctorPassword').value='';
 get('doctorLoginError').textContent='';
 get('doctorLoggedName').textContent='';
 get('caseView').hidden=true;
 get('roomList').replaceChildren();
 get('lookupCode').value='';
 get('doctorErr').textContent='';
 get('message').value='';
 get('replyState').textContent='';
 get('replyDraftStatus')?.replaceChildren();
 window.currentDoctorCase=null;
}
function closeDoctorSession(){
 doctorNavigationId++; // invalida un login o una carga de médicos que siga pendiente
 clearDoctorView();
 // Encadena la terminación para evitar que un acceso inmediato reutilice la sesión.
 doctorExitPromise=doctorExitPromise.catch(()=>{}).then(()=>
  fetch('/api/doctor/logout',{method:'POST',credentials:'same-origin',cache:'no-store'}).catch(()=>{})
 );
}

function syncToChoice(){
 get('choiceLanguage').value=get('language').value;
 get('choiceContrast').checked=get('contrast').checked;
 get('choiceLarge').checked=get('large').checked;
 get('choiceSpeak').checked=get('speak').checked;
}
function render(next){
 if(next!=='form')window.triageStopGuidedAudio?.();
 if(page==='review'&&next!=='review'||next==='review'&&page!=='review')resetReview();
 if(['doctor','doctor-login'].includes(page)&&!['doctor','doctor-login'].includes(next))closeDoctorSession();
 if(next==='welcome')patientIdentity=null;
  if(next==='welcome')window.triageAutocompleteReset?.();
 if(page==='voice'&&next!=='voice')window.triageVoiceStop?.();
 page=next;document.body.dataset.screen=next;
  sincronizarCancelacion(next);
 for(const [el,screen] of [[home,'welcome'],[identity,'identity'],[choice,'options'],[doctorLogin,'doctor-login'],[review,'review']])el.hidden=next!==screen;
 get('globalBack').hidden=next==='welcome'||['identity','options','form','voice'].includes(next);
 get('patient').hidden=!['voice','form'].includes(next);
 get('doctor').hidden=next!=='doctor';
 if(next==='doctor')get('refreshRooms')?.click();
 if(next==='form')document.body.classList.remove('form-hidden');
 if(next==='voice')document.body.classList.add('form-hidden');
 if(next==='options')syncToChoice();
 if(next==='form'&&['p0','p1','p3','p4','p5'].every(id=>get(id).hidden))get('p0').hidden=false;
 window.scrollTo({top:0,behavior:'instant'});
}
// PC4: los controles de Inicio comparten el mismo estado con Preferencias y el formulario.
function syncHomeAccessibility(){
 for(const [homeId,settingId] of [['homeContrast','contrast'],['homeLarge','large']]){
  const homeControl=get(homeId),setting=get(settingId);
  if(homeControl&&setting)homeControl.checked=setting.checked;
 }
}
window.triageSyncHomeAccessibility=syncHomeAccessibility;
for(const [homeId,settingId] of [['homeContrast','contrast'],['homeLarge','large']]){
 get(homeId).addEventListener('change',()=>{
  const setting=get(settingId);setting.checked=get(homeId).checked;
  setting.dispatchEvent(new Event('change',{bubbles:true}));
 });
}
syncHomeAccessibility();
get('entryPatient').onclick=()=>render('identity');
get('patientIdForm').onsubmit=e=>{
 e.preventDefault();const dni=get('patientDni').value.trim(),nombre=get('patientFullName').value.normalize('NFC').trim().toLocaleUpperCase('es-PE').toLocaleUpperCase('es-PE');get('patientFullName').value=nombre;
 if(!/^\d{8}$/.test(dni)||!/^[\p{L}][\p{L}\p{M} .'-]{2,99}$/u.test(nombre)){get('patientIdError').textContent='Ingresa un DNI de 8 dígitos y un nombre válido.';return}
 patientIdentity={dni,nombre};get('patientIdError').textContent='';get('alias').value=nombre;
 render('options');
};
async function openDoctorLogin(){
 // El acceso al rol médico siempre empieza desde una pantalla de login vacía.
 const entryId=++doctorNavigationId;
 clearDoctorView();
 render('doctor-login');
 get('doctorSelect').replaceChildren(new Option('Cargando profesionales…',''));
 try{
  await doctorExitPromise;
  // También descarta una cookie anterior a una recarga del navegador.
  const logoutResponse=await fetch('/api/doctor/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
  if(!logoutResponse.ok)throw Error('No se pudo cerrar la sesión anterior. Reintenta el acceso.');
  if(entryId!==doctorNavigationId||page!=='doctor-login')return;
  const r=await fetch('/api/doctor/list',{cache:'no-store'});
  const items=await r.json();if(!r.ok)throw Error('No se pudo consultar el personal.');
  if(entryId!==doctorNavigationId||page!=='doctor-login')return;
  get('doctorSelect').replaceChildren(new Option('Selecciona un profesional',''));
  for(const doctor of items)get('doctorSelect').append(new Option(doctor.nombre,String(doctor.id)));
 }catch(e){
  if(entryId!==doctorNavigationId||page!=='doctor-login')return;
  get('doctorSelect').replaceChildren(new Option('No se pudo cargar el personal',''));
  get('doctorLoginError').textContent=e.message;
 }
}
get('entryDoctor').onclick=openDoctorLogin;
get('doctorLoginForm').onsubmit=async e=>{
 e.preventDefault();if(page!=='doctor-login')return;
 const entryId=doctorNavigationId;
 get('doctorLoginError').textContent='';
 try{
  const r=await fetch('/api/doctor/login',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({id:get('doctorSelect').value,password:get('doctorPassword').value})});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Credenciales incorrectas.');
  // Una respuesta demorada no debe reabrir la bandeja si el usuario salió.
  if(entryId!==doctorNavigationId||page!=='doctor-login'){
   await fetch('/api/doctor/logout',{method:'POST',credentials:'same-origin'}).catch(()=>{});
   return;
  }
  get('doctorPassword').value='';get('doctorLoggedName').textContent=data.doctor.nombre;
  render('doctor');
 }catch(err){if(entryId===doctorNavigationId&&page==='doctor-login')get('doctorLoginError').textContent=err.message}
};
const logout=document.createElement('button');logout.type='button';logout.id='doctorLogout';logout.textContent='Cerrar sesión';logout.className='btn-sm';
const doctorHeader=document.createElement('div');doctorHeader.className='doctor-login-info';
const doctorLoggedName=document.createElement('strong');doctorLoggedName.id='doctorLoggedName';doctorHeader.append(doctorLoggedName,logout);
get('doctor').querySelector('h1').after(doctorHeader);
logout.onclick=()=>render('welcome'); // salir dispara el cierre de sesión en render()
get('entryReview').onclick=()=>render('review');
get('reviewForm').onsubmit=async e=>{
 e.preventDefault();const dni=get('reviewDni').value.trim(),status=get('reviewStatus'),list=get('reviewList');
 reviewController?.abort();
 const controller=new AbortController();reviewController=controller;
 const requestId=++reviewRequestId;
 list.replaceChildren();if(!/^\d{8}$/.test(dni)){status.textContent='Ingresa un DNI válido de 8 dígitos.';return}
 status.textContent='Consultando triajes registrados…';
 try{
  // Cada consulta se obtiene nuevamente de SQLite a través de la API.
  const r=await fetch('/api/cases/by-dni?dni='+encodeURIComponent(dni),{signal:controller.signal,cache:'no-store'});
  const items=await r.json();
  if(requestId!==reviewRequestId||page!=='review')return;
  if(!r.ok)throw Error(items.error||'No se pudo obtener el historial.');
  status.textContent=items.length?`Se encontraron ${items.length} triaje(s) para el DNI indicado.`:'No se encontraron triajes para este DNI.';
  for(const item of items){
   const card=document.createElement('article');card.className='review-case';
   const title=document.createElement('h2');title.textContent='Caso SALA-'+item.code;
   const info=document.createElement('p');const date=new Date(item.createdAt);
   info.textContent=`${item.nombre||'Paciente'} · ${Number.isNaN(date.getTime())?'Fecha no disponible':date.toLocaleString('es-PE')} · ${item.region||'Zona no registrada'}`;
   const badge=document.createElement('button');badge.type='button';badge.className='review-state '+(item.attended?'attended':'pending');
   badge.textContent=item.attended?'Atendido · Ver respuesta':'En proceso de respuesta';badge.disabled=!item.attended;
   const responses=document.createElement('div');responses.hidden=true;responses.className='review-response';
   badge.onclick=async()=>{
    if(!responses.hidden){responses.hidden=true;return}
    responses.textContent='Cargando respuesta…';responses.hidden=false;
    try{
     const r=await fetch('/api/cases/by-code?code='+encodeURIComponent(item.code),{signal:controller.signal,cache:'no-store'});
     const c=await r.json();if(requestId!==reviewRequestId||page!=='review')return;
     if(!r.ok||c.dni!==dni)throw Error('No se pudo recuperar la respuesta.');
     responses.replaceChildren();for(const answer of c.replies||[]){const text=document.createElement('p');text.className='review-message';text.textContent=(answer.author||'Personal de salud')+': '+answer.message;responses.append(text)}
    }catch(err){if(requestId===reviewRequestId&&page==='review'&&err.name!=='AbortError')responses.textContent=err.message}
   };
   card.append(title,info,badge,responses);list.append(card);
  }
 }catch(err){if(requestId===reviewRequestId&&page==='review'&&err.name!=='AbortError')status.textContent=err.message}
};
get('chooseVoice').onclick=()=>{render('voice');window.triageVoiceEnter?.()};get('chooseForm').onclick=()=>render('form');
back.onclick=()=>{if(page==='doctor'&&window.triageDoctorDetailIsOpen?.()){window.triageDoctorGoBoard?.();return;}render(['voice','form'].includes(page)?'options':page==='options'?'identity':'welcome')};
for(const [from,to] of [['choiceLanguage','language'],['choiceContrast','contrast'],['choiceLarge','large'],['choiceSpeak','speak']]){
 get(from).addEventListener('change',()=>{get(to)[from==='choiceLanguage'?'value':'checked']=get(from)[from==='choiceLanguage'?'value':'checked'];get(to).dispatchEvent(new Event('change',{bubbles:true}))});
}
// Los roles solo se eligen en la bienvenida; no hay atajos de rol en otras vistas.
window.triageNavigate=render;
// Tarea 1 (Lec-LAB 11): borrador de respuesta al paciente con personalidad graduable.
// Solo rellena el texto; el registro exige la confirmación explícita de app.js.
const replyBox=document.createElement('div');replyBox.className='reply-draft-box';
const replyPanel=mountPersonalityPanel(replyBox,{title:'Borrador de respuesta con IA · personalidad',preset:'profesional',hint:'Propone cuidados generales no farmacológicos, signos de alarma y datos a confirmar, elegidos de un catálogo cerrado por zona. No diagnostica ni receta.'});
const replyDraftButton=document.createElement('button');replyDraftButton.type='button';replyDraftButton.id='replyDraft';replyDraftButton.textContent='Generar borrador de respuesta';
const replyDraftStatus=document.createElement('p');replyDraftStatus.id='replyDraftStatus';replyDraftStatus.className='helper';replyDraftStatus.setAttribute('role','status');
replyBox.append(replyDraftButton,replyDraftStatus);
get('message').closest('label').before(replyBox);
replyDraftButton.onclick=async()=>{
 const code=window.currentDoctorCase?.code;
 if(!code){replyDraftStatus.textContent='Selecciona primero un caso de la bandeja.';return}
 replyDraftButton.disabled=true;replyDraftStatus.textContent='Redactando borrador…';
 try{
  const {personality,preset}=replyPanel.get();
  const r=await fetch('/api/doctor/reply-draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code,personality,preset})});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Error del servicio');
  get('message').value=data.draft;get('message').dispatchEvent(new Event('input',{bubbles:true}));
  const origin=data.generated?'IA remota ('+data.mode+')':'borrador local simulado';
  replyDraftStatus.textContent='Borrador listo · '+origin+' · personalidad '+(data.preset==='personalizada'?'personalizada':data.preset)+'. Revísalo y edítalo; nada se registra hasta que confirmes el envío.'+(data.warning?' '+data.warning:'');
 }catch(e){replyDraftStatus.textContent='No se pudo preparar el borrador: '+e.message}
 finally{replyDraftButton.disabled=false}
};
render('welcome');
