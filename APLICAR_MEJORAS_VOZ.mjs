import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.');
const files=['assistant.mjs','server.mjs','public/vui.js','public/navigation.js','public/styles.css','public/sw.js'];
const contents=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]));
function replace(f,a,b){if(!contents[f].includes(a))throw Error('No se encontró el fragmento esperado en '+f+': '+a.slice(0,80));contents[f]=contents[f].replace(a,b)}
const helper=`// PC4: validación conservadora y terminología clínica descriptiva, sin diagnóstico.
function clinicalAnswer(index,original,lang){
 const raw=original.trim().replace(/[.!?]+$/,'');const t=clean(raw);
 if(lang==='qu')return /^(ari|mana|allinmi|sulpayki|gracias|si|no)$/.test(t)&&index!==3?null:raw;
 if(/^(?:muchas gracias|gracias|de nada|ok|okay|bien|si|claro|correcto|entendido|aj[aá]|buenos dias|hola)$/.test(t))return null;
 if(index===0){
  if(/^(?:no|nada|no se|tengo sintomas|me siento mal|estoy mal|me duele|dolor|molestia|tengo dolor)$/.test(t))return null;
  const terms={'dolor de cabeza':'Cefalea referida','me duele la cabeza':'Cefalea referida','dolor de garganta':'Dolor faríngeo referido','me duele la garganta':'Dolor faríngeo referido','dolor de barriga':'Dolor abdominal referido','dolor de estomago':'Dolor abdominal referido','me duele el estomago':'Dolor abdominal referido','tos':'Tos referida','fiebre':'Fiebre referida (sin medición informada)','mareo':'Mareo referido','mareos':'Mareos referidos'};
  return terms[t]||raw;
 }
 if(index===1){if(/^(?:no se|no recuerdo|desconozco)$/.test(t))return 'Tiempo de evolución no precisado';if(/^(?:hace |desde )?[0-9]+$/.test(t)||!/\\b(?:hoy|ayer|anteayer|hora[s]?|dia[s]?|semana[s]?|mes(?:es)?|ano[s]?|manana|noche|tarde|momento|recien|anoche)\\b/.test(t))return null;return raw;}
 if(index===2){const m=t.match(/^(?:(?:es|esta|dolor|molestia|intensidad)\\s+)*(leve|moderad[oa]|fuerte|intens[oa]|sever[oa])$/);if(m)return /leve/.test(m[1])?'Leve':/moderad/.test(m[1])?'Moderada':'Intensa';if(/^(no se|no puedo precisar)$/.test(t))return 'No precisada';return null;}
 if(/^(no|ninguno|ninguna|ningun sintoma|no tengo mas sintomas|no tengo otros sintomas|sin otros sintomas|nada mas)$/.test(t))return 'No refiere otros síntomas';
 if(/^(?:tengo |si tengo |hay |tengo otros |tengo mas )?(?:mas |otros )?sintomas$/.test(t)||/^(si tengo|si hay|no se|tengo mas|tengo otros)$/.test(t))return null;
 return raw;
}
function clinicalNarrative(s){const a=s.slots;return ['Motivo de consulta: '+(a.motivo||'No precisado'),'Tiempo de evolución referido: '+(a.inicio||'No precisado'),'Intensidad referida: '+(a.intensidad||'No precisada'),'Síntomas asociados: '+(a.adicionales||'No precisados')].map(v=>v.replace(/[.]+$/,'')).join('. ')+'.';}
`;
replace('assistant.mjs','export async function replyTo(',helper+'\nexport async function replyTo(');
replace('assistant.mjs',"  s.slots[keys[s.index]]=original;s.index++;",`  const validated=clinicalAnswer(s.index,original,s.lang);
  if(validated===null){const prompts=['¿Cuál es tu molestia principal? Por ejemplo, dolor de cabeza, tos o fiebre.','¿Desde cuándo empezó? Indica un tiempo, por ejemplo hace dos días.','¿La molestia es leve, moderada o fuerte?','¿Qué otros síntomas tienes? Menciónalos uno por uno, o indica que no tienes otros.'];return end(s,s.lang==='qu'?question(s,s.index):prompts[s.index],'aclaracion');}
  s.slots[keys[s.index]]=validated;s.index++;`);
replace('assistant.mjs',"`Resumen de lo declarado: ${vals}. Es para revisión médica; no es un diagnóstico.`","`Resumen para revisión médica: ${clinicalNarrative(s)} No constituye un diagnóstico.`");
replace('assistant.mjs',"/^(si|sí|confirmo|correcto|allinmi|ari)/i.test(t)","/^(si|confirmo|correcto|allinmi|ari)(?:[.! ]*)$/i.test(t)");
// Preserve long descriptive answers instead of diverting them as queries.
replace('assistant.mjs',"(patterns.complex.test(t)||original.length>160)&&consent","patterns.complex.test(t)&&consent");
replace('server.mjs',"obj.summary=localSummary(obj).summary;","obj.summary=['Región anatómica: '+(obj.region||'No precisada'),'Motivo de consulta: '+(obj.answers.motivo||'No precisado'),'Tiempo de evolución referido: '+(obj.answers.inicio||'No precisado'),'Intensidad referida: '+(obj.answers.intensidad||'No precisada'),'Síntomas asociados: '+(obj.answers.adicionales||'No precisados')].map(v=>v.replace(/[.]+$/,'')).join('. ')+'. Información declarada por el paciente; pendiente de valoración profesional.';");
replace('public/vui.js',"let session='',slots={},busy=false,voiceEnabled=false,","let voiceRequest=0,voicePending=false,voicePreferred=true;\nlet session='',slots={},busy=false,voiceEnabled=false,");
replace('public/vui.js',"function notice(s){el('vuiNotice').textContent=s}",`function notice(s){el('vuiNotice').textContent=s}
function syncMic(){const b=el('vuiMic');b.classList.toggle('mic-active',voiceEnabled);b.setAttribute('aria-pressed',String(voiceEnabled));b.disabled=voicePending;b.textContent=voicePending?'Solicitando permiso…':voiceEnabled?'■ Detener voz':'🎙 Activar voz';}`);
replace('public/vui.js',"if(data.ended){voiceEnabled=false;el('vuiMic').textContent='🎙 Activar voz';status('Entrevista detenida')}","if(data.ended){disableVoice();status('Entrevista detenida')}");
replace('public/vui.js',"renderResult(data);el('vuiMic').disabled=false;el('vuiSend').disabled=false;await speak(data.reply)","renderResult(data);syncMic();el('vuiSend').disabled=false;await speak(data.reply)");
replace('public/vui.js',"catch(e){status('Error');notice(e.message)}finally{busy=false}","catch(e){status('Error');notice(e.message)}finally{busy=false;if(voiceEnabled&&session)listen()}");
replace('public/vui.js',"async function enableVoice(){\n  try{","async function enableVoice(){\n  if(voiceEnabled||voicePending)return;const request=++voiceRequest;voicePending=true;syncMic();\n  try{");
replace('public/vui.js',"micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});","const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});if(request!==voiceRequest){stream.getTracks().forEach(t=>t.stop());return;}micStream=stream;");
replace('public/vui.js',"voiceEnabled=true;el('vuiMic').textContent='■ Detener voz';","if(request!==voiceRequest)return;voiceEnabled=true;syncMic();");
replace('public/vui.js',"if(!busy)listen();\n  }catch(e){voiceEnabled=false;notice('No se pudo activar el micrófono: '+e.message)}","if(!busy&&session)listen();\n  }catch(e){if(request===voiceRequest){disableVoice();notice('No se pudo activar el micrófono: '+e.message)}}finally{if(request===voiceRequest){voicePending=false;syncMic()}}");
replace('public/vui.js',"function disableVoice(){voiceEnabled=false;","function disableVoice(){voiceRequest++;voicePending=false;voiceEnabled=false;");
replace('public/vui.js',"el('vuiMic').textContent='🎙 Activar voz';status('Modo texto');","syncMic();status('Modo texto');");
replace('public/vui.js',"if(!voiceEnabled||busy||!micStream||recorder?.state==='recording')return;","if(!voiceEnabled||!session||busy||!micStream||recorder?.state==='recording')return;");
replace('public/vui.js',"el('vuiStart').onclick=async()=>{disableVoice();await start()};","el('vuiStart').onclick=async()=>{if(busy)return;stopRecording();session='';if(voicePreferred&&!voiceEnabled&&!voicePending)await enableVoice();await start()};");
replace('public/vui.js',"el('vuiMic').onclick=()=>voiceEnabled?disableVoice():enableVoice();\nwindow.triageVoiceStop=()=>{if(voiceEnabled)disableVoice()};","el('vuiMic').onclick=()=>{voicePreferred=!voiceEnabled;if(voiceEnabled)disableVoice();else enableVoice()};\nwindow.triageVoiceEnter=()=>{voicePreferred=true;syncMic();enableVoice()};\nwindow.triageVoiceStop=()=>{disableVoice()};");
replace('public/vui.js',"if(voiceEnabled)disableVoice();session='';el('vuiStart')","if(voiceEnabled||voicePending)disableVoice();session='';el('vuiStart')");
replace('public/navigation.js',"get('chooseVoice').onclick=()=>render('voice');","get('chooseVoice').onclick=()=>{render('voice');window.triageVoiceEnter?.()};");
contents['public/styles.css']+='\n/* PC4: estado visible del micrófono en ambos contrastes */\n#vuiMic.mic-active{background:#006c83!important;color:#fff!important;border-color:#006c83!important}body.high #vuiMic.mic-active{background:#efb34c!important;color:#111!important;border-color:#efb34c!important}#vuiMic:active{transform:translateY(1px)}\n';
if(!/const cache='[^']+';/.test(contents['public/sw.js']))throw Error('Cache no encontrada');contents['public/sw.js']=contents['public/sw.js'].replace(/const cache='[^']+';/,"const cache='triagevoz-pc4-voz-clinica-v1';");
const backup=path.join(path.dirname(root),'PC4_Respaldo_Voz_'+new Date().toISOString().replace(/[:.]/g,'-'));
for(const f of files){fs.mkdirSync(path.dirname(path.join(backup,f)),{recursive:true});fs.copyFileSync(path.join(root,f),path.join(backup,f));}
try{for(const f of files)fs.writeFileSync(path.join(root,f),contents[f]);for(const f of files.filter(f=>/\.(mjs|js)$/.test(f))){const r=spawnSync(process.execPath,['--check',path.join(root,f)],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr||'Error de sintaxis '+f);} }catch(e){for(const f of files)fs.copyFileSync(path.join(backup,f),path.join(root,f));throw e;}
console.log('Cambios aplicados. Sintaxis JavaScript validada. Respaldo: '+backup);console.log('No se modificó SQLite ni se ejecutó Git.');
