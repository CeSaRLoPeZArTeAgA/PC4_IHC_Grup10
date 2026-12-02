// Navegación PC4: cada ingreso a revisión reinicia la consulta y cada acceso médico exige login.
import {mountPersonalityPanel} from './personality-ui.js';
import {playVoice} from './voice-client.js';
import {translateUiText} from './i18n-dictionary.js';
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
home.innerHTML=`<div class="entry-symbol" aria-hidden="true">✚</div><p class="eyebrow">UNI · CC451 · PC4</p><h1>TriageVoz Rural</h1><div class="home-language-box"><div class="home-language-icon" aria-hidden="true"><img src="/icono-idiomas-aq.png" alt="" width="58" height="58" loading="eager" decoding="async"></div><label for="homeLanguage">Seleccione el idioma</label><select id="homeLanguage" aria-label="Seleccione el idioma"><option value="es">Español</option><option value="qu">Quechua</option></select></div><div class="home-accessibility" role="group" aria-label="Opciones de accesibilidad"><label class="home-accessibility-option" for="homeContrast"><input id="homeContrast" type="checkbox"> <span>Alto contraste</span></label><label class="home-accessibility-option" for="homeLarge"><input id="homeLarge" type="checkbox"> <span>Texto grande</span></label><label class="home-accessibility-option" for="homeSpeak"><input id="homeSpeak" type="checkbox"> <span>Leer instrucciones por voz</span></label></div><p class="entry-description">Registra las molestias mediante voz, texto o selección corporal. El profesional de salud revisa el caso.</p><div class="entry-actions"><button id="entryPatient" type="button">Soy paciente</button><button id="entryDoctor" type="button">Personal de salud</button></div><button id="entryReview" type="button" class="entry-review">Revisión de diagnóstico · Consultar mis triajes</button>`;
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
// PC4-VOZ-NATURAL-V44: narración opcional de instrucciones fijas, sin datos clínicos.
let screenVoice=null,screenVoiceNotice=null;
function stopScreenVoice(){screenVoice?.abort();screenVoice=null;if(screenVoiceNotice){screenVoiceNotice.remove();screenVoiceNotice=null;}}
function narrateScreen(){
 stopScreenVoice();if(!get('speak').checked||page==='form'||page==='voice')return;
 const texts={welcome:'Registra las molestias mediante voz, texto o selección corporal. El profesional de salud revisa el caso.',identity:'Ingrese datos del paciente que pasara Triaje',options:'Elige el idioma y las ayudas que necesites.', 'doctor-login':'Selecciona personal que atenderá.',doctor:get('doctorDetail')?.hidden===false?'Revisión de diagnóstico':'Bandeja de casos',review:get('reviewDetail')?.hidden===false?'Revisión de diagnóstico':'Ingresa el DNI usado al registrar tus triajes para consultar sus estados y respuestas.'};
 const panels={welcome:home,identity,options:choice,'doctor-login':doctorLogin,doctor:get('doctor'),review};
 const raw=texts[page],panel=panels[page];if(!raw||!panel)return;
 const lang=get('language').value==='qu'?'qu':'es',text=translateUiText(raw,lang);
 if(lang==='qu'&&text===raw)return;
 const controller=new AbortController();screenVoice=controller;
 void playVoice(text,lang,{signal:controller.signal}).catch(()=>{if(controller.signal.aborted||screenVoice!==controller)return;const p=document.createElement('p');p.className='helper';p.setAttribute('role','status');p.textContent=translateUiText('La lectura por voz no está disponible. Puedes continuar leyendo o repetir.',lang);panel.append(p);screenVoiceNotice=p;});
}
window.triageNarrateScreen=()=>{if(page==='doctor')narrateScreen();};
get('language').addEventListener('change',()=>{stopScreenVoice();queueMicrotask(narrateScreen);});
get('speak').addEventListener('change',()=>{if(!get('speak').checked)stopScreenVoice();else narrateScreen();});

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
 closeHistoryDetail();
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
 stopScreenVoice();
 if(next!=='form')window.triageStopGuidedAudio?.();
 if(page==='review'&&next!=='review'||next==='review'&&page!=='review')resetReview();
 if(['doctor','doctor-login'].includes(page)&&!['doctor','doctor-login'].includes(next))closeDoctorSession();
 if(next==='welcome')patientIdentity=null;
  if(next==='welcome')window.triageAutocompleteReset?.();
 if(page==='voice'&&next!=='voice')window.triageVoiceStop?.();
 stopScreenVoice();page=next;document.body.dataset.screen=next;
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
 if(next==='form')window.triageReadGuidedStep?.();else if(next!=='voice')narrateScreen();
}
// PC4: los controles de Inicio comparten el mismo estado con Preferencias y el formulario.
function syncHomeAccessibility(){
 for(const [homeId,settingId] of [['homeContrast','contrast'],['homeLarge','large'],['homeSpeak','speak']]){
  const homeControl=get(homeId),setting=get(settingId);
  if(homeControl&&setting)homeControl.checked=setting.checked;
 }
}
window.triageSyncHomeAccessibility=syncHomeAccessibility;
for(const [homeId,settingId] of [['homeContrast','contrast'],['homeLarge','large'],['homeSpeak','speak']]){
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
// PC4-HISTORIAL-PACIENTE-V5
const historyNode=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const historyDate=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString('es-PE',{timeZone:'America/Lima'});};
const historyFilters=historyNode('div',undefined,'pc4-history-filters');
for(const [id,label] of [['reviewFrom','Desde'],['reviewTo','Hasta']]){const l=historyNode('label',label);const input=historyNode('input');input.type='date';input.id=id;l.append(input);historyFilters.append(l);}
get('reviewSearch').before(historyFilters);
// PC4-HISTORIAL-FECHAS-OBLIGATORIAS-V1
function pc4HistoryValidDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
function pc4HistoryReady(){const dni=get('reviewDni').value.trim(),from=get('reviewFrom').value,to=get('reviewTo').value;return /^[1-9]\d{7}$/.test(dni)&&pc4HistoryValidDate(from)&&pc4HistoryValidDate(to)&&from<=to;}
function pc4HistorySync(){get('reviewSearch').disabled=!pc4HistoryReady();}
for(const id of ['reviewFrom','reviewTo'])get(id).required=true;
for(const id of ['reviewDni','reviewFrom','reviewTo'])get(id).addEventListener('input',()=>{reviewRequestId++;reviewController?.abort();reviewController=null;get('reviewList').replaceChildren();get('reviewStatus').textContent=get('reviewFrom').value&&get('reviewTo').value&&get('reviewFrom').value>get('reviewTo').value?'La fecha inicial no puede ser posterior a la fecha final.':'';pc4HistorySync();});
get('reviewForm').addEventListener('reset',()=>queueMicrotask(pc4HistorySync));
pc4HistorySync();
const historyDetail=historyNode('section',undefined,'pc4-history-detail');historyDetail.id='reviewDetail';historyDetail.hidden=true;get('reviewList').after(historyDetail);
// PC4-SALIR-HISTORIAL-V1: visible tanto en historial como en detalle.
const historyExit=historyNode('button','Salir');historyExit.id='reviewExit';historyExit.type='button';
const historyExitActions=historyNode('div',undefined,'pc4-history-exit-actions');
// PC4-BOTONES-INFERIORES-V1
const historyReturn=historyNode('button','← Regresar');historyReturn.id='reviewReturn';historyReturn.type='button';
historyReturn.onclick=()=>back.click();

historyExitActions.append(historyReturn,historyExit);review.append(historyExitActions);
historyExit.onclick=()=>render('welcome');

// PC4-REGRESAR-UNICO-V1: usar exclusivamente el botón global.
const historyBody=historyNode('div');historyDetail.append(historyBody);
let historyDetailSeq=0,historyFocus=null;
function closeHistoryDetail(){historyDetailSeq++;historyDetail.hidden=true;historyBody.replaceChildren();get('reviewForm').hidden=false;get('reviewList').hidden=false;historyFocus?.focus();historyFocus=null;if(page==='review')narrateScreen();}

function historyField(dl,label,value){const dd=historyNode('dd',String(value||'No consignado'),'pc4-history-data');if(label==='Fotos adjuntas')dd.dataset.photoUi='1';dl.append(historyNode('dt',label),dd);}
// PC4-FOTOS-I18N-V1
async function openPatientHistory(item,dni,controller,requestId,focus){
 const detailId=++historyDetailSeq;historyFocus=focus;get('reviewForm').hidden=true;get('reviewList').hidden=true;historyDetail.hidden=false;historyBody.replaceChildren(historyNode('p','Cargando consulta…'));historyReturn.focus();narrateScreen();
 const active=()=>detailId===historyDetailSeq&&requestId===reviewRequestId&&page==='review';
 try{const r=await fetch('/api/cases/by-code?code='+encodeURIComponent(item.code),{signal:controller.signal,cache:'no-store'});const c=await r.json();if(!active())return;if(!r.ok||c.dni!==dni)throw Error('No se pudo recuperar la consulta.');
 const replies=Array.isArray(c.replies)?c.replies:[];const dl=historyNode('dl');
 for(const [label,value] of [['Código de consulta','SALA-'+c.code],['Paciente',c.nombre||c.alias],['DNI',c.dni],['Fecha de triaje',historyDate(c.createdAt)],['Estado',replies.length?'Atendido':'En proceso de respuesta'],['Ubicación del malestar',c.region],['Motivo de consulta',c.answers?.motivo],['Tiempo de evolución',c.answers?.inicio],['Intensidad',c.answers?.intensidad],['Síntomas asociados',c.answers?.adicionales],['Resumen clínico',c.summary],['Fotos adjuntas',c.imageCount?c.imageCount+' foto(s), visibles solo para el personal de salud':'Ninguna']])historyField(dl,label,value);
 historyBody.replaceChildren(historyNode('h2','Detalle de consulta'),dl,historyNode('h3','Respuesta del personal de salud'));
 if(!replies.length)historyBody.append(historyNode('p','En espera de respuesta del personal de salud.'));
 for(const reply of replies){const article=historyNode('article',undefined,'review-response');article.append(historyNode('strong',reply.author||'Personal de salud','pc4-history-data'),historyNode('p',historyDate(reply.createdAt),'pc4-history-data'),historyNode('p',reply.message||'','review-message pc4-history-data'));historyBody.append(article);}
 }catch(err){if(active()&&err.name!=='AbortError')historyBody.replaceChildren(historyNode('p',err.message));}
}
function patientHistoryTable(list,items,attended,open){
 const section=historyNode('section',undefined,'pc4-history-bucket '+(attended?'attended':'pending'));
 const title=historyNode('h2',(attended?'Atendidos':'En proceso de respuesta')+' ('+items.length+')');section.append(title);
 if(!items.length){section.append(historyNode('p','No hay triajes en este grupo.'));list.append(section);return;}
 const scroll=historyNode('div',undefined,'pc4-history-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',attended?'Historial de atendidos':'Historial de pendientes');
 const table=historyNode('table',undefined,'pc4-history-table'),head=table.createTHead().insertRow(),body=table.createTBody();
 for(const label of ['Fecha de triaje','Código de consulta','Ubicación del malestar','Intensidad',...(attended?['Fecha de respuesta']:[])]){const th=historyNode('th',label);th.scope='col';head.append(th);}
 for(const item of items){const row=body.insertRow();row.className='pc4-history-row';const values=[historyDate(item.createdAt),'SALA-'+item.code,item.region||'—',item.intensidad||'—',...(attended?[historyDate(item.replyAt)]:[])];let button;values.forEach((value,i)=>{const cell=row.insertCell();cell.className='pc4-history-data';if(i===1){button=historyNode('button',value,'pc4-history-link');button.type='button';button.onclick=()=>open(item,button);cell.append(button);}else cell.textContent=value;});/* PC4-RESPONSIVE-V1 */ table.setAttribute('role','table');head.setAttribute('role','row');for(const h of head.cells)h.setAttribute('role','columnheader');row.setAttribute('role','row');for(const cell of row.cells){cell.setAttribute('role','cell');cell.dataset.label=head.cells[cell.cellIndex]?.textContent||'';} row.onclick=e=>{if(!e.target.closest('button'))open(item,button);};}
 scroll.append(table);section.append(scroll);list.append(section);
}
get('reviewForm').onsubmit=async e=>{
 e.preventDefault();const dni=get('reviewDni').value.trim(),status=get('reviewStatus'),list=get('reviewList');
 reviewController?.abort();closeHistoryDetail();const controller=new AbortController();reviewController=controller;const requestId=++reviewRequestId;
 list.replaceChildren();const from=get('reviewFrom').value,to=get('reviewTo').value;
 if(!pc4HistoryReady()){status.textContent='Ingresa un DNI válido y ambas fechas en orden correcto.';pc4HistorySync();return;}
 if(from&&to&&from>to){status.textContent='La fecha inicial no puede ser posterior a la fecha final.';return;}
 status.textContent='Consultando triajes registrados…';
 try{const params=new URLSearchParams({dni,from,to});const r=await fetch('/api/patient/history?'+params,{signal:controller.signal,cache:'no-store'});const items=await r.json();if(requestId!==reviewRequestId||page!=='review')return;if(!r.ok)throw Error(items.error||'No se pudo obtener el historial.');
 status.textContent=items.length?'Se encontraron '+items.length+' triaje(s) para el DNI indicado.':'No se encontraron triajes para este DNI.';
 const open=(item,focus)=>openPatientHistory(item,dni,controller,requestId,focus);
 patientHistoryTable(list,items.filter(x=>x.attended),true,open);patientHistoryTable(list,items.filter(x=>!x.attended),false,open);
 }catch(err){if(requestId===reviewRequestId&&page==='review'&&err.name!=='AbortError')status.textContent=err.message;}
};

get('chooseVoice').onclick=()=>{render('voice');window.triageVoiceEnter?.()};get('chooseForm').onclick=()=>render('form');
back.onclick=()=>{if(page==='review'&&!historyDetail.hidden){closeHistoryDetail();return;}if(page==='doctor'&&window.triageDoctorDetailIsOpen?.()){window.triageDoctorGoBoard?.();return;}render(['voice','form'].includes(page)?'options':page==='options'?'identity':'welcome')};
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
