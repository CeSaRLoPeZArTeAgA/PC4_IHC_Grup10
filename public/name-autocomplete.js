/** PC4-DNI-PARCHE-AUTONOMO-V4
 * Búsqueda por DNI y autocompletado de nombres ficticios en memoria, sin depender
 * de etiquetas de parches anteriores. Recupera el nombre histórico canónico.
 */
export const normalizarNombre = value => String(value ?? '').normalize('NFC').replace(/\s+/g,' ').toLocaleUpperCase('es-PE');
export const prefijoNombre = value => normalizarNombre(value).trim().slice(0,2);
export function filtrarNombres(values,text){
  const q=normalizarNombre(text).trim();
  if(q.length<2)return [];
  return [...new Set(values.map(normalizarNombre))].filter(n=>n.startsWith(q)).slice(0,8);
}
export function mountPatientNameAutocomplete(){
  const dni=document.getElementById('patientDni');
  const input=document.getElementById('patientFullName');
  const form=document.getElementById('patientIdForm');
  if(!dni||!input||!form)throw Error('Faltan los campos de identificación del paciente');
  let box=document.getElementById('patientNameSuggestions');
  if(!box){
    box=document.createElement('div');box.id='patientNameSuggestions';
    box.className='patient-name-suggestions';box.setAttribute('role','listbox');
    box.hidden=true;
    const wrapper=document.createElement('div');wrapper.className='patient-name-autocomplete';
    const parent=input.closest('label');
    if(parent){parent.replaceWith(wrapper);wrapper.append(parent,box)}
    else input.after(box);
  }
  input.setAttribute('autocapitalize','characters');
  input.setAttribute('spellcheck','false');
  input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-controls',box.id);
  input.setAttribute('aria-expanded','false');
  const status=document.getElementById('patientNameDniStatus')||document.createElement('p');
  status.id='patientNameDniStatus';status.className='patient-name-dni-status';
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  if(!status.isConnected)(input.closest('.patient-name-autocomplete')||input.closest('label')||input).after(status);
  status.hidden=true;
  let controller=null,sequence=0,lastDni='',resolvedDni='',names=[],options=[],active=-1,composing=false;
  const cache=new Map();
  function message(value){status.textContent=value;status.hidden=!value}
  function close(){box.replaceChildren();box.hidden=true;options=[];active=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')}
  function stop(){sequence++;controller?.abort();controller=null;close()}
  function unlock(){input.readOnly=false;input.removeAttribute('aria-readonly');delete input.dataset.pc4NameDni}
  function reset(){stop();cache.clear();lastDni='';resolvedDni='';names=[];unlock();input.value='';message('')}
  function choose(index){const value=options[index];if(!value)return;input.value=value;close();input.dispatchEvent(new Event('change',{bubbles:true}));input.focus()}
  function activate(index){active=(index+options.length)%options.length;
    [...box.children].forEach((item,i)=>{item.setAttribute('aria-selected',String(i===active));if(i===active){input.setAttribute('aria-activedescendant',item.id);item.scrollIntoView?.({block:'nearest'})}})}
  function suggestions(){close();if(input.readOnly||document.activeElement!==input)return;
    options=filtrarNombres(names,input.value);if(!options.length)return;
    for(const [i,name]of options.entries()){
      const btn=document.createElement('button');btn.type='button';btn.className='patient-name-option';
      btn.id='patientNameOption'+i;btn.setAttribute('role','option');btn.setAttribute('aria-selected','false');
      btn.textContent=name;btn.addEventListener('pointerdown',e=>e.preventDefault());btn.onclick=()=>choose(i);box.append(btn);
    }
    box.hidden=false;input.setAttribute('aria-expanded','true');
  }
  function useIdentity(data,d){
    if(dni.value.trim()!==d)return;
    resolvedDni=d;
    names=Array.isArray(data?.nombres)?data.nombres.map(normalizarNombre):[];
    const canonical=normalizarNombre(data?.nombre||'').trim();
    if(canonical){
      input.value=canonical;input.readOnly=true;input.setAttribute('aria-readonly','true');input.dataset.pc4NameDni=d;close();
      message(data.multiple
        ? 'Se encontraron nombres diferentes asociados a este DNI. Se recuperó el primer nombre histórico; solicita una corrección administrativa si corresponde.'
        : 'Nombre recuperado automáticamente de la base de datos.');
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }else{unlock();message('');suggestions()}
  }
  function lookup(){
    const d=dni.value.trim();
    if(d===lastDni && (resolvedDni===d||controller))return;
    const previous=lastDni;
    stop();lastDni=d;resolvedDni='';names=[];
    if(previous.length===8&&previous!==d){input.value='';unlock()}
    else if(input.readOnly&&input.dataset.pc4NameDni!==d){input.value='';unlock()}
    message('');
    if(!/^\d{8}$/.test(d))return;
    if(cache.has(d)){useIdentity(cache.get(d),d);return}
    const seq=sequence;
    controller=new AbortController();const ctl=controller;
    message('Consultando nombre registrado…');
    void (async()=>{
      try{
        const r=await fetch('/api/patients/name-by-dni?dni='+encodeURIComponent(d),{credentials:'same-origin',cache:'no-store',signal:ctl.signal});
        if(!r.ok)throw Error('No se pudo consultar el DNI');
        const data=await r.json();
        if(ctl.signal.aborted||seq!==sequence||dni.value.trim()!==d)return;
        cache.set(d,data);if(cache.size>12)cache.delete(cache.keys().next().value);
        useIdentity(data,d);
      }catch(err){if(err?.name!=='AbortError'&&seq===sequence){resolvedDni=d;unlock();message('No se pudo recuperar el nombre. Verifica el DNI antes de continuar.')}}
      finally{if(controller===ctl)controller=null}
    })();
  }
  function uppercase(){const old=input.value,up=normalizarNombre(old);if(old!==up){
    const start=input.selectionStart,end=input.selectionEnd;input.value=up;
    try{input.setSelectionRange(start,end)}catch{}
  }suggestions()}
  input.addEventListener('compositionstart',()=>composing=true);
  input.addEventListener('compositionend',()=>{composing=false;uppercase()});
  input.addEventListener('input',()=>{if(!composing)uppercase()});
  input.addEventListener('focus',suggestions);
  input.addEventListener('keydown',event=>{
    if(event.key==='Escape'){if(!box.hidden){event.preventDefault();close()}return}
    if(box.hidden||!options.length)return;
    if(event.key==='ArrowDown'){event.preventDefault();activate(active+1)}
    else if(event.key==='ArrowUp'){event.preventDefault();activate(active<0?options.length-1:active-1)}
    else if(event.key==='Enter'&&active>=0){event.preventDefault();choose(active)}
    else if(event.key==='Tab')choose(active<0?0:active);
  });
  input.addEventListener('blur',()=>setTimeout(close,120));
  dni.addEventListener('input',lookup);
  // Evitar que el formulario avance mientras todavía se consulta la identidad.
  form.addEventListener('submit',event=>{
    const d=dni.value.trim();
    if(/^\d{8}$/.test(d)&&resolvedDni!==d){
      event.preventDefault();event.stopImmediatePropagation();
      message('Consultando nombre registrado…');lookup();
    }
  },true);
  window.triageAutocompleteReset=reset;
  if(/^\d{8}$/.test(dni.value.trim()))lookup();
  return{reset};
}
