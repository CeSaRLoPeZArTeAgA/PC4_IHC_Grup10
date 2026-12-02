// PC4: idioma global de la PWA (Español/Quechua sureño).
// Traduce la interfaz, nunca el relato clínico ni los mensajes del paciente/médico.
import {translateUiText} from './i18n-dictionary.js';
const $=id=>document.getElementById(id);
const sourceTexts=new WeakMap();
const sourceAttributes=new WeakMap();
let current='es';
const rawTextExcludedSelector=[
 '#caseDetails dd','#review dd','#replyHistory li p','#replyConfirmText',
 '#summaryText','#doctorResponse','#reviewList .review-message',
 '#reviewList .review-case>p','#caseReview .pc4-history-data',
 '#roomList .room-alias','#vuiMessages .vui-bubble p',
 '#message','#answer','#region' // entradas de usuario y datos clínicos no se traducen
].join(',');
function notClinical(node){
 const parent=node.parentElement;
 return parent && !parent.closest('script,style,code,pre,svg') && (!parent.closest(rawTextExcludedSelector)||parent.matches('[data-photo-ui]'));
}
function restoreText(node){
 if(!notClinical(node)||node.parentElement?.closest('#homeLanguage,#choiceLanguage,#language'))return;
 const currentValue=node.nodeValue;
 let prev=sourceTexts.get(node);
 if(!prev||currentValue!==prev.display){
  prev={original:currentValue,display:currentValue};
 }
 const clean=prev.original.trim();
 if(!clean){sourceTexts.set(node,prev);return}
 const result=translateNotice(clean,current);
 const next=prev.original.replace(clean,result);
 if(currentValue!==next)node.nodeValue=next;
 sourceTexts.set(node,{original:prev.original,display:next});
}
function restoreAttr(el,name){
 if(el.matches('input[type="password"]')&&name==='value')return;
 const currentValue=el.getAttribute(name);if(currentValue===null)return;
 let bag=sourceAttributes.get(el);
 if(!bag){bag={};sourceAttributes.set(el,bag)}
 let prev=bag[name];
 if(!prev||currentValue!==prev.display)prev={original:currentValue,display:currentValue};
 const next=translateNotice(prev.original,current);
 if(currentValue!==next)el.setAttribute(name,next);
 bag[name]={original:prev.original,display:next};
}
function walk(root){
 if(!root)return;
 if(root.nodeType===Node.TEXT_NODE){restoreText(root);return}
 if(root.nodeType!==Node.ELEMENT_NODE&&root.nodeType!==Node.DOCUMENT_NODE)return;
 const el=root.nodeType===Node.ELEMENT_NODE?root:null;
 if(el&&el.matches('script,style,code,pre'))return;
 if(el){for(const attr of ['placeholder','aria-label','title','alt'])restoreAttr(el,attr)}
 const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let node;while((node=tw.nextNode()))restoreText(node);
 if(el)for(const descendant of el.querySelectorAll('[placeholder],[aria-label],[title],[alt]')){
  for(const attr of ['placeholder','aria-label','title','alt'])restoreAttr(descendant,attr);
 }
}
function apply(lang){
 current=lang==='qu'?'qu':'es';
 document.documentElement.lang=current==='qu'?'qu-PE':'es-PE';
 document.body.dataset.uiLanguage=current;
 if($('homeLanguage')&&$('homeLanguage').value!==current)$('homeLanguage').value=current;
 if($('choiceLanguage')&&$('choiceLanguage').value!==current)$('choiceLanguage').value=current;
 walk(document.body);
 if(window.__pc4I18nValidationReady)syncValidationMessages();
}
window.triageTranslate=(text)=>translateNotice(text,current);
window.triageUILanguage=()=>current;
const original=$('language');
const home=$('homeLanguage');
// Cada recarga de la aplicación inicia en español; la elección se mantiene entre pantallas.
// Se reemplaza cualquier preferencia de idioma que haya quedado guardada en una sesión anterior.
original.value='es';
if(home)home.value='es';
original.dispatchEvent(new Event('change',{bubbles:true}));
original.addEventListener('change',()=>apply(original.value));
home?.addEventListener('change',()=>{
 original.value=home.value;
 original.dispatchEvent(new Event('change',{bubbles:true}));
});
apply('es');
let scheduled=false;
const observer=new MutationObserver(records=>{
 if(scheduled)return;
 // Traducción diferida para textos que aparecen al recibir respuestas de la API.
 // La aplicación puede seguir creando elementos en español, mientras la vista permanece en quechua.
 if(!records.some(r=>r.type==='childList'||r.type==='characterData'))return;
 scheduled=true;
 queueMicrotask(()=>{
  scheduled=false;
  if(current==='qu')walk(document.body);
 });
});
observer.observe(document.body,{subtree:true,childList:true,characterData:true});


// PC4-ALERTAS-VALIDACION-QUECHUA-2026
// El navegador genera sus propios tooltips de "required" en el idioma del navegador.
// Se cancelan esos tooltips y se muestra una validación accesible de nuestra aplicación.
const VALIDATION_FORMS=new Set(['patientIdForm','doctorLoginForm','reviewForm']);
const VALIDATION_FIELDS={
 patientDni:{es:'Ingrese el DNI (8 dígitos).',qu:'DNI yupayta qillqay (8 yupay).'},
 patientFullName:{es:'Ingrese el nombre completo.',qu:'Hunt’asqa sutita qillqay.'},
 doctorSelect:{es:'Seleccione un profesional de salud.',qu:'Huk hampiqta akllay.'},
 doctorPassword:{es:'Ingrese su contraseña.',qu:'Pakay rimayta qillqay.'},
 reviewDni:{es:'Ingrese el DNI (8 dígitos).',qu:'DNI yupayta qillqay (8 yupay).'},
};
function validationTarget(form){
 return ({patientIdForm:'patientIdError',doctorLoginForm:'doctorLoginError',reviewForm:'reviewStatus'})[form.id]||null;
}
function validationText(field){
 const lang=current==='qu'?'qu':'es';
 if(field.validity?.patternMismatch&&/Dni$/.test(field.id)){
  return lang==='qu'?'DNIqa 8 yupayniyuq kanan.':'El DNI debe contener exactamente 8 dígitos.';
 }
 if(field.validity?.tooLong||field.validity?.tooShort||field.validity?.typeMismatch){
  return lang==='qu'?'Allin willakuyta qillqay.':'Ingrese un valor válido.';
 }
 return VALIDATION_FIELDS[field.id]?.[lang]||(lang==='qu'?'Kay kitita hunt’achiy.':'Complete este campo.');
}
function showValidation(field){
 const form=field.closest('form');
 if(!form||!VALIDATION_FORMS.has(form.id))return false;
 const target=$(validationTarget(form));if(!target)return false;
 target.textContent=validationText(field);
 target.dataset.pc4Validation=field.id;
 target.setAttribute('role','alert');
 target.setAttribute('aria-live','assertive');
 field.setAttribute('aria-invalid','true');
 return true;
}
document.addEventListener('invalid',event=>{
 const target=event.target;
 if(!(target instanceof HTMLElement)||!target.closest('form'))return;
 const form=target.closest('form');
 if(!VALIDATION_FORMS.has(form.id))return;
 event.preventDefault(); // Evita "Rellena este campo" de Edge/Chrome, que no respeta el idioma de la PWA.
 if(!form.dataset.pc4ValidationHandled){
  form.dataset.pc4ValidationHandled='1';
  showValidation(target);
  target.focus({preventScroll:false});
  setTimeout(()=>{delete form.dataset.pc4ValidationHandled},0);
 }
},true);
function clearValidation(field){
 const form=field.closest?.('form');
 if(!form||!VALIDATION_FORMS.has(form.id))return;
 const target=$(validationTarget(form));
 if(target?.dataset.pc4Validation){
  target.textContent='';delete target.dataset.pc4Validation;
  if(target.id==='reviewStatus')target.setAttribute('role','status');
 }
 field.removeAttribute('aria-invalid');
}
document.addEventListener('input',event=>{if(event.target instanceof HTMLElement)clearValidation(event.target)},true);
document.addEventListener('change',event=>{if(event.target instanceof HTMLElement)clearValidation(event.target)},true);
document.addEventListener('reset',event=>{
 const form=event.target;if(!VALIDATION_FORMS.has(form?.id))return;
 const target=$(validationTarget(form));
 if(target){target.textContent='';delete target.dataset.pc4Validation;if(target.id==='reviewStatus')target.setAttribute('role','status')}
 form.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
},true);
function syncValidationMessages(){
 for(const formId of VALIDATION_FORMS){
  const form=$(formId),error=$(validationTarget(form||{}));
  if(!form||!error?.dataset.pc4Validation)continue;
  const field=$(error.dataset.pc4Validation);
  if(field)error.textContent=validationText(field);
 }
}
// Se usa únicamente para mensajes propios, no para transcribir ni traducir datos clínicos.
function translateNotice(value,lang=current){
 const text=String(value??'');
 if(lang!=='qu')return text;
 const direct=translateUiText(text,'qu');if(direct!==text)return direct;
 const prefix=[
  ['No se pudo actualizar la bandeja: ','Manam casokunata musuqchayta atikunchu: '],
  ['No se pudo abrir el caso: ','Casota manam kichayta atikunchu: '],
  ['No se guardó la respuesta: ','Kutichiyqa manam waqaychasqachu: '],
  ['No se pudo preparar el borrador: ','Borradorta manam wakichiyta atikunchu: '],
  ['No fue posible completar la acción: ','Rurayta manam tukuyta atikunchu: '],
  ['Pendiente de envío: ','Kachay suyasqa: '],
  ['No es posible consultar el estado del caso: ','Casopa imayna kasqanta manam tapuyta atikunchu: '],
  ['No se pudo activar el micrófono: ','Mikrufunuta manam kichayta atikunchu: '],
  ['Error del servicio: ','Yanapaqpa pantaynin: '],
  ['Transcripción detenida: ','Rimay qillqaman tikray sayachisqa: '],
  ['La voz quechua no está disponible: ','Qhichwa rimayqa manam kanchu: '],
  ['Borrador listo · ','Borrador wakichisqa · '],
  ['Voz quechua experimental: ','Qhichwa rimayqa yantasqaraqmi: '],
 ];
 for(const [es,qu] of prefix)if(text.startsWith(es))return qu+translateNotice(text.slice(es.length),lang);
 return text;
}
function triageDialog(message,confirmation=false){
 const lang=current==='qu'?'qu':'es';
 const display=translateNotice(message,lang);
 const old=document.getElementById('pc4AppAlertDialog');
 if(old?.open)old.close('cancel');
 let dlg=old;
 if(!dlg){
  dlg=document.createElement('dialog');dlg.id='pc4AppAlertDialog';dlg.className='pc4-app-dialog';
  dlg.setAttribute('aria-labelledby','pc4DialogTitle');
  const heading=document.createElement('h2');heading.id='pc4DialogTitle';
  const body=document.createElement('p');body.id='pc4DialogMessage';body.setAttribute('aria-live','polite');
  const actions=document.createElement('div');actions.className='pc4-dialog-actions';
  const cancel=document.createElement('button');cancel.id='pc4DialogCancel';cancel.type='button';
  const accept=document.createElement('button');accept.id='pc4DialogAccept';accept.type='button';accept.className='primary';
  actions.append(cancel,accept);dlg.append(heading,body,actions);document.body.append(dlg);
 }
 dlg.querySelector('#pc4DialogTitle').textContent=confirmation?(lang==='qu'?'Rurayta chiqaqchay':'Confirmar acción'):(lang==='qu'?'Willakuy':'Aviso');
 dlg.querySelector('#pc4DialogMessage').textContent=display;
 const btnNo=dlg.querySelector('#pc4DialogCancel'),btnYes=dlg.querySelector('#pc4DialogAccept');
 btnNo.textContent=lang==='qu'?'Saqiy':'Cancelar';
 btnYes.textContent=lang==='qu'?'Allinmi':'Aceptar';
 btnNo.hidden=!confirmation;
 if(typeof dlg.showModal!=='function'){
  return Promise.resolve(confirmation?window.confirm(display):(nativeAlert(display),true));
 }
 return new Promise(resolve=>{
  function done(event){
   dlg.removeEventListener('close',done);
   resolve(dlg.returnValue==='accept');
  }
  dlg.addEventListener('close',done,{once:true});
  btnYes.onclick=()=>dlg.close('accept');
  btnNo.onclick=()=>dlg.close('cancel');
  dlg.showModal();
  btnYes.focus();
 });
}
const nativeAlert=window.alert.bind(window);
window.triageAlert=message=>triageDialog(message,false);
window.triageConfirm=message=>triageDialog(message,true);
// Las alertas de app.js y navigation.js utilizan este diálogo bilingüe.
window.alert=message=>{void window.triageAlert(message)};
window.__pc4I18nValidationReady=true;


// PC4-FOTOS-I18N-V1
