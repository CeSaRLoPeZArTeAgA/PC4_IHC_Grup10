import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.');
console.log('Instalador de estados V3: '+root);
const files=['public/app.js','public/navigation.js','public/styles.css','public/sw.js'];
const original=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]));
const next=Object.fromEntries(files.map(f=>[f,original[f].replace(/\r\n/g,'\n')]));
function sub(f,a,b){
 if(typeof a==='string'&&!next[f].includes(a)){
  const trimmed=a.trimStart();
  if(next[f].includes(trimmed))a=trimmed;
 }
 if(!(a instanceof RegExp ? a.test(next[f]) : next[f].includes(a)))throw Error('No se encontró el bloque esperado: '+f+' / '+String(a).slice(0,150));
 next[f]=next[f].replace(a,()=>b);
}
const app='public/app.js';
if(original[app].includes('PC4-ESTADOS-BOTONES-V1')){console.log('La corrección ya está instalada.');process.exit(0);}
sub(app,/function msg\(s\)\{[\s\S]*?\n\}/,`// PC4-ESTADOS-BOTONES-V1
let guidedRecognition=null,guidedSpeech=null,guidedListening=false,guidedSpeaking=false;
function activeControl(button,active){if(!button)return;button.classList.toggle('pc4-working',active);button.setAttribute('aria-pressed',String(active));}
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
 const old=guidedRecognition;guidedRecognition=null;guidedListening=false;
 if(old){try{old.abort()}catch{}}
 const speech=guidedSpeech;guidedSpeech=null;guidedSpeaking=false;
 if(speech)window.speechSynthesis?.cancel();
 for(const b of document.querySelectorAll('#patient .pc4-working'))activeControl(b,false);
 syncGuidedControls();
}
window.triageStopGuidedAudio=stopGuidedAudio;
function msg(s,button=null){
 if(guidedListening)return;
 if((!userProfile.speak&&!button)||!('speechSynthesis'in window))return;
 const prior=guidedSpeech;guidedSpeech=null;
 if(prior){activeControl(prior.button,false);speechSynthesis.cancel();}
 const u=new SpeechSynthesisUtterance(s);
 u.lang=$('language').value==='qu'?'qu-PE':'es-PE';
 u.rate=userProfile.rhythm==='pausado'?0.82:1.0;
 guidedSpeech={u,button};guidedSpeaking=true;activeControl(button,true);syncGuidedControls();
 const finish=()=>{if(guidedSpeech?.u!==u)return;guidedSpeech=null;guidedSpeaking=false;activeControl(button,false);syncGuidedControls();};
 u.onend=finish;u.onerror=finish;
 try{speechSynthesis.speak(u)}catch{finish()}
}`);
sub(app,'function show(n){','function show(n){\n  stopGuidedAudio();');
sub(app,"  if(n===4)renderReview();","  if(n===4)renderReview();\n  syncGuidedControls();");
sub(app," const region=$('region').value.trim();"," const region=$('region').value.trim();\n syncGuidedControls();");
sub(app," b.classList.toggle('selected',isSel);"," b.classList.toggle('selected',isSel);\n b.setAttribute('aria-pressed',String(isSel));");
sub(app," p.classList.toggle('selected',isSel);"," p.classList.toggle('selected',isSel);\n p.setAttribute('aria-pressed',String(isSel));");
sub(app,/function dictate\(target\)\{[\s\S]*?\n\}\ndocument\.querySelectorAll\('\[data-saytarget\]'\)\.forEach\(b=>b\.onclick=\(\)=>dictate\(\$\(b\.dataset\.saytarget\)\)\);/,`function dictate(target,button){
 if(guidedSpeaking)return;
 if(guidedRecognition){stopGuidedAudio();return;}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){alert('Este navegador no dispone de dictado. Puedes escribir sin perder información.');return;}
 const r=new SR();guidedRecognition=r;guidedListening=true;activeControl(button,true);syncGuidedControls();
 r.lang=$('language').value==='qu'?'qu-PE':'es-PE';r.interimResults=false;
 const finish=()=>{if(guidedRecognition!==r)return;guidedRecognition=null;guidedListening=false;activeControl(button,false);syncGuidedControls();};
 r.onresult=e=>{if(guidedRecognition!==r)return;const transcript=Array.from(e.results).filter(res=>res.isFinal).map(res=>res[0].transcript).join(' ').trim();if(!transcript)return;target.value=target.id==='region'?transcript:[target.value.trim(),transcript].filter(Boolean).join(' ');target.dispatchEvent(new Event('input',{bubbles:true}));};
 r.onend=finish;r.onerror=e=>{if(guidedRecognition!==r)return;finish();if(e.error!=='aborted'){recordCorrection('Dictado por voz con error o cancelado');alert('El dictado no fue reconocido. Puedes continuar por escrito.');}};
 try{r.start()}catch{finish();alert('No fue posible iniciar el micrófono. Usa el teclado.')}
}
document.querySelectorAll('[data-saytarget]').forEach(b=>b.onclick=()=>dictate($(b.dataset.saytarget),b));
$('answer').addEventListener('input',syncGuidedControls);
syncGuidedControls();`);
sub(app,"$('zoneNext').onclick=()=>{","$('zoneNext').onclick=()=>{\n  if($('zoneNext').disabled)return;");
sub(app,"  $('answer').value=session.answers[keys[question]]||'';","  $('answer').value=session.answers[keys[question]]||'';\n  syncGuidedControls();");
sub(app,"    if(userProfile.speak){\n      msg('Tómate el tiempo que necesites. Si lo deseas, pulsa explicar más fácil.');","    if(userProfile.speak&&!guidedListening&&!guidedSpeaking){\n      msg('Tómate el tiempo que necesites. Si lo deseas, pulsa explicar más fácil.');");
sub(app,"$('qNext').onclick=()=>{","$('qNext').onclick=()=>{\n  if($('qNext').disabled)return;");
sub(app,"$('dictate').onclick=()=>dictate($('answer'));","$('dictate').onclick=()=>dictate($('answer'),$('dictate'));");
sub(app,"$('repeat').onclick=()=>msg(questions[question][0]);","$('repeat').onclick=()=>msg($('questionLabel').textContent,$('repeat'));");
sub(app,"  msg(questions[question][1]);","  msg(questions[question][1],$('simplify'));");
sub(app,"$('restart').onclick=()=>{","$('restart').onclick=()=>{stopGuidedAudio();");
// In-flight actions that already disable their buttons must remain visibly busy.
sub(app,"const b=$('summarize');b.disabled=true;","const b=$('summarize');b.disabled=true;b.classList.add('pc4-working');b.setAttribute('aria-busy','true');");
sub(app,"finally{b.disabled=false}};","finally{b.disabled=false;b.classList.remove('pc4-working');b.removeAttribute('aria-busy')}};");
sub('public/navigation.js','function render(next){',"function render(next){\n if(next!=='form')window.triageStopGuidedAudio?.();");
next['public/styles.css']+=`\n/* PC4-ESTADOS-BOTONES-V1: respuesta visual y estados accesibles */
button:active:not(:disabled),button.pc4-working,button.selected,button[aria-pressed="true"] {background:#006c83!important;color:#fff!important;border-color:#006c83!important;box-shadow:0 0 0 2px #006c8340;}
body.high button:active:not(:disabled),body.high button.pc4-working,body.high button.selected,body.high button[aria-pressed="true"] {background:#efb34c!important;color:#111!important;border-color:#efb34c!important;box-shadow:0 0 0 2px #efb34c55;}
button:disabled:not(.pc4-working){background:#e5e8eb!important;color:#606b75!important;border-color:#a7b0b8!important;box-shadow:none!important;opacity:1!important;cursor:not-allowed!important;}
body.high button:disabled:not(.pc4-working){background:#292929!important;color:#a9a9a9!important;border-color:#656565!important;box-shadow:none!important;opacity:1!important;cursor:not-allowed!important;}
#patient .body-part.selected{outline:none;}
html body #patient button.pc4-working{background:#006c83!important;color:#fff!important;border-color:#006c83!important;}
html body.high #patient button.pc4-working{background:#efb34c!important;color:#111!important;border-color:#efb34c!important;}
html body #patient button#qNext:disabled,html body #patient button#zoneNext:disabled{background:#e5e8eb!important;color:#606b75!important;border-color:#a7b0b8!important;box-shadow:none!important;}
html body.high #patient button#qNext:disabled,html body.high #patient button#zoneNext:disabled{background:#292929!important;color:#a9a9a9!important;border-color:#656565!important;box-shadow:none!important;}
`;
sub('public/sw.js',/const cache=['"][^'"\n]+['"];/,"const cache='triagevoz-pc4-estados-botones-v7';");
// Parse all candidate JS before writing anything (ES modules use .mjs temporary files).
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pc4-estados-'));
try{for(const f of files.filter(f=>f.endsWith('.js'))){const t=path.join(temp,path.basename(f)+'.mjs');fs.writeFileSync(t,next[f]);const p=spawnSync(process.execPath,['--check',t],{encoding:'utf8'});if(p.status!==0)throw Error(p.stderr||'Error de sintaxis: '+f);}}finally{fs.rmSync(temp,{recursive:true,force:true});}
const backup=path.join(path.dirname(root),'PC4_Respaldo_Estados_'+new Date().toISOString().replace(/[:.]/g,'-'));
for(const f of files){const dst=path.join(backup,f);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,original[f]);}
try{for(const f of files)fs.writeFileSync(path.join(root,f),next[f]);}catch(e){for(const f of files)fs.writeFileSync(path.join(root,f),original[f]);throw e;}
console.log('Corrección aplicada. Sintaxis validada. Respaldo: '+backup);console.log('Sin cambios en SQLite. No se ejecutó commit ni push.');
