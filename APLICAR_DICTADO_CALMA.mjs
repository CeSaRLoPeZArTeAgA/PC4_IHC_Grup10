import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.');
const files=['public/app.js','public/styles.css','public/sw.js'];
const original=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]));
const next=Object.fromEntries(files.map(f=>[f,original[f].replace(/\r\n/g,'\n')]));
const app='public/app.js';
if(next[app].includes('PC4-DICTADO-CALMA-V1')){console.log('La correccion ya esta instalada.');process.exit(0);}
if(!next[app].includes('PC4-ESTADOS-BOTONES-V1'))throw Error('Se requiere el instalador de estados V3 previamente aplicado. No se modifico ningun archivo.');
function sub(f,a,b){if(!(a instanceof RegExp?a.test(next[f]):next[f].includes(a)))throw Error('No se encontro el bloque esperado en '+f+': '+String(a).slice(0,100)+'. No se modifico ningun archivo.');next[f]=next[f].replace(a,()=>b);}
sub(app,/function activeControl\(button,active\)\{[^\n]*\}/,`// PC4-DICTADO-CALMA-V1
let guidedDictationCleanup=null,guidedDictationStop=null,guidedHelpOffered=false;
const GUIDED_HELP_MS=30000, GUIDED_SILENCE_MS=5000, GUIDED_MAX_DICTATION_MS=90000;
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
}`);
sub(app,'function stopGuidedAudio(){','function stopGuidedAudio(){\n cancelGuidedHelp();guidedDictationCleanup?.();guidedDictationCleanup=null;guidedDictationStop=null;');
sub(app,' guidedSpeech={u,button};guidedSpeaking=true;activeControl(button,true);syncGuidedControls();',' cancelGuidedHelp();guidedSpeech={u,button};guidedSpeaking=true;activeControl(button,true);syncGuidedControls();');
sub(app,'guidedSpeech=null;guidedSpeaking=false;activeControl(button,false);syncGuidedControls();};','guidedSpeech=null;guidedSpeaking=false;activeControl(button,false);syncGuidedControls();armGuidedHelp();};');
sub(app,/function dictate\(target,button\)\{[\s\S]*?\n\}(?=\s*document\.querySelectorAll\('\[data-saytarget\]'\))/,`function dictate(target,button){
 if(guidedSpeaking)return;
 if(guidedRecognition){guidedDictationStop?.();return;}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){alert('Este navegador no dispone de dictado. Puedes escribir sin perder información.');return;}
 cancelGuidedHelp();
 const r=new SR();guidedRecognition=r;guidedListening=true;activeControl(button,true);syncGuidedControls();
 r.lang=$('language').value==='qu'?'qu-PE':'es-PE';r.continuous=true;r.interimResults=false;
 const base=target.id==='region'?'':target.value.trim();
 let silenceTimer=null,maxTimer=null,speakingNow=false,stopping=false;
 const clearSilence=()=>{clearTimeout(silenceTimer);silenceTimer=null;};
 const cleanup=()=>{clearSilence();clearTimeout(maxTimer);};guidedDictationCleanup=cleanup;
 const stop=()=>{if(guidedRecognition!==r||stopping)return;stopping=true;cleanup();try{r.stop()}catch{finish()}};
 guidedDictationStop=stop;
 const waitForSilence=()=>{clearSilence();if(!stopping)silenceTimer=setTimeout(stop,GUIDED_SILENCE_MS);};
 const finish=()=>{cleanup();if(guidedRecognition!==r)return;guidedRecognition=null;guidedDictationCleanup=null;guidedDictationStop=null;guidedListening=false;activeControl(button,false);syncGuidedControls();armGuidedHelp();};
 r.onstart=()=>{if(guidedRecognition!==r)return;activeControl(button,true);};
 r.onspeechstart=()=>{if(guidedRecognition!==r)return;speakingNow=true;clearSilence();};
 r.onspeechend=()=>{if(guidedRecognition!==r)return;speakingNow=false;waitForSilence();};
 r.onresult=e=>{
  if(guidedRecognition!==r)return;
  const transcript=Array.from(e.results).filter(res=>res.isFinal).map(res=>res[0].transcript).join(' ').trim();
  if(!transcript)return;
  target.value=[base,transcript].filter(Boolean).join(' ');target.dispatchEvent(new Event('input',{bubbles:true}));
  if(!speakingNow)waitForSilence();
 };
 r.onend=finish;
 r.onerror=e=>{if(guidedRecognition!==r)return;finish();if(!['aborted','no-speech'].includes(e.error)){recordCorrection('Dictado por voz con error o cancelado');alert('El dictado no fue reconocido. Puedes continuar por escrito.');}};
 try{r.start();maxTimer=setTimeout(stop,GUIDED_MAX_DICTATION_MS);}catch{finish();alert('No fue posible iniciar el micrófono. Usa el teclado.');}
}`);
sub(app,"$('answer').addEventListener('input',syncGuidedControls);","$('answer').addEventListener('input',()=>{syncGuidedControls();armGuidedHelp();});");
sub(app,/  \/\/ Temporizador de 10 segundos:[^\n]*\n[\s\S]*?\n  \},10000\);/,`  guidedHelpOffered=false;
  armGuidedHelp();`);
sub(app,'function renderQuestion(){','function renderQuestion(){\n  stopGuidedAudio();');
// The original time-based rhythm metric remains unchanged; only the reminder delay changes.
next['public/styles.css']+=`\n/* PC4-DICTADO-CALMA-V1: captura visible incluso durante pausas */
html body #patient button#dictate[data-pc4-recording="true"],html body #patient button[data-saytarget][data-pc4-recording="true"]{background:#006c83!important;color:#fff!important;border:2px solid #006c83!important;box-shadow:0 0 0 3px #006c834d!important;opacity:1!important;}
html body.high #patient button#dictate[data-pc4-recording="true"],html body.high #patient button[data-saytarget][data-pc4-recording="true"]{background:#efb34c!important;color:#111!important;border:2px solid #efb34c!important;box-shadow:0 0 0 3px #efb34c66!important;opacity:1!important;}
#patient button[data-pc4-recording="true"]::after{content:' ●';font-weight:900;}
`;
sub('public/sw.js',/const cache\s*=\s*['"][^'"\n]+['"]\s*;/,"const cache='triagevoz-pc4-dictado-calma-v1';");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pc4-dictado-'));
try{for(const f of files.filter(f=>f.endsWith('.js'))){const dest=path.join(tmp,path.basename(f)+'.mjs');fs.writeFileSync(dest,next[f]);const r=spawnSync(process.execPath,['--check',dest],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);}}finally{fs.rmSync(tmp,{recursive:true,force:true});}
const backup=path.join(path.dirname(root),'PC4_Respaldo_Dictado_'+new Date().toISOString().replace(/[:.]/g,'-'));
for(const f of files){const dest=path.join(backup,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,original[f]);}
try{for(const f of files)fs.writeFileSync(path.join(root,f),next[f]);}catch(e){for(const f of files)fs.writeFileSync(path.join(root,f),original[f]);throw e;}
console.log('Dictado y aviso corregidos. Sintaxis validada. Respaldo: '+backup);console.log('Sin cambios en SQLite. No se ejecuto commit ni push.');
