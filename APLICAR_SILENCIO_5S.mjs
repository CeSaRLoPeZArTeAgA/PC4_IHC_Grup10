import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.');
const files=['public/app.js','public/sw.js'];
const original=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]));
const next=Object.fromEntries(files.map(f=>[f,original[f].replace(/\r\n/g,'\n')]));
const app=next[files[0]];
if(app.includes('PC4-SILENCIO-5S-V1')){console.log('Ya instalado.');process.exit(0);}
if(!app.includes('PC4-DICTADO-CALMA-V1'))throw Error('Se requiere el parche Dictado Calma. No se modificaron archivos.');
const pattern=/function dictate\(target,button\)\{[\s\S]*?\n\}(?=\s*document\.querySelectorAll\('\[data-saytarget\]'\))/;
if(!pattern.test(app))throw Error('No se encontro dictate. No se modificaron archivos.');
next[files[0]]=app.replace(pattern,()=>`// PC4-SILENCIO-5S-V1
function dictate(target,button){
 if(guidedSpeaking)return;
 if(guidedRecognition){guidedDictationStop?.();return;}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){alert('Este navegador no dispone de dictado. Puedes escribir sin perder información.');return;}
 cancelGuidedHelp();
 const r=new SR();guidedRecognition=r;guidedListening=true;activeControl(button,true);syncGuidedControls();
 r.lang=$('language').value==='qu'?'qu-PE':'es-PE';r.continuous=true;r.interimResults=false;
 const base=target.id==='region'?'':target.value.trim();
 let timer=null,maxTimer=null,speakingNow=false,ended=false,stopping=false,deadline=null;
 const current=()=>guidedRecognition===r;
 const clearWait=()=>{clearTimeout(timer);timer=null;};
 const cleanup=()=>{clearWait();clearTimeout(maxTimer);};guidedDictationCleanup=cleanup;
 const finish=()=>{cleanup();if(!current())return;guidedRecognition=null;guidedDictationCleanup=null;guidedDictationStop=null;guidedListening=false;activeControl(button,false);syncGuidedControls();armGuidedHelp();};
 const close=()=>{if(!current()||stopping)return;stopping=true;cleanup();if(!ended){try{r.stop()}catch{}if(current()&&!ended){try{r.abort()}catch{}}}finish();};
 const schedule=()=>{clearWait();if(!current()||deadline===null||speakingNow)return;timer=setTimeout(close,Math.max(0,deadline-Date.now()));};
 const markSilence=()=>{speakingNow=false;deadline=Date.now()+GUIDED_SILENCE_MS;schedule();};
 guidedDictationStop=()=>{if(!current())return;if(deadline===null||speakingNow)markSilence();if(!ended){try{r.stop()}catch{ended=true;}}schedule();};
 r.onstart=()=>{if(current())activeControl(button,true);};
 r.onspeechstart=()=>{if(!current()||stopping)return;speakingNow=true;deadline=null;clearWait();};
 r.onspeechend=()=>{if(current()&&!stopping)markSilence();};
 r.onresult=e=>{
  if(!current())return;
  const transcript=Array.from(e.results).filter(res=>res.isFinal).map(res=>res[0].transcript).join(' ').trim();
  if(!transcript)return;
  target.value=[base,transcript].filter(Boolean).join(' ');target.dispatchEvent(new Event('input',{bubbles:true}));
  if(!speakingNow&&deadline===null&&!stopping)markSilence();
 };
 r.onend=()=>{if(!current())return;ended=true;if(stopping)return;if(deadline===null||speakingNow)markSilence();else schedule();};
 r.onerror=e=>{if(!current())return;if(stopping)return;ended=true;if(!['aborted','no-speech'].includes(e.error)){finish();recordCorrection('Dictado por voz con error o cancelado');alert('El dictado no fue reconocido. Puedes continuar por escrito.');}else if(deadline===null||speakingNow)markSilence();else schedule();};
 try{r.start();maxTimer=setTimeout(()=>{if(current()){if(deadline===null||speakingNow)markSilence();guidedDictationStop?.();}},GUIDED_MAX_DICTATION_MS);}catch{finish();alert('No fue posible iniciar el micrófono. Usa el teclado.');}
}`);
if(!/const cache\s*=\s*['"][^'"\n]+['"]\s*;/.test(next[files[1]]))throw Error('No se encontro cache.');
next[files[1]]=next[files[1]].replace(/const cache\s*=\s*['"][^'"\n]+['"]\s*;/,"const cache='triagevoz-pc4-silencio-5s-v1';");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pc4-5s-'));
try{for(const f of files){const dest=path.join(tmp,path.basename(f)+'.mjs');fs.writeFileSync(dest,next[f]);const r=spawnSync(process.execPath,['--check',dest],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);}}finally{fs.rmSync(tmp,{recursive:true,force:true});}
const backup=path.join(path.dirname(root),'PC4_Respaldo_Silencio_'+Date.now());
for(const f of files){const dest=path.join(backup,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,original[f]);}
try{for(const f of files)fs.writeFileSync(path.join(root,f),next[f]);}catch(e){for(const f of files)fs.writeFileSync(path.join(root,f),original[f]);throw e;}
console.log('Silencio de 5 segundos instalado. Sintaxis validada. Respaldo: '+backup);console.log('Sin cambios en SQLite. Sin commit ni push.');
