import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=process.cwd();
const moduleText="// PC4-REVISION-CLINICA-V1: normalizacion descriptiva, sin inferir diagnosticos.\nconst raw = v => String(v ?? '').trim().replace(/\\s+/g,' ');\nconst key = v => raw(v).toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[.!?]+$/,'').trim();\nconst quoted = v => raw(v) ? 'Referido: «'+raw(v)+'»' : 'No consignado';\nconst symptoms = [\n [/^(?:me duele la cabeza|dolor de cabeza|cefalea)$/, 'Cefalea referida'],\n [/^(?:me duele la espalda|dolor de espalda|dolor en la espalda|dorsalgia)$/, 'Dolor de espalda referido (localización no precisada)'],\n [/^(?:me duele la espalda baja|dolor lumbar|lumbalgia|dolor en la zona lumbar)$/, 'Dolor lumbar referido'],\n [/^(?:me duele la garganta|dolor de garganta|dolor en la garganta)$/, 'Dolor faríngeo referido'],\n [/^(?:me duele el abdomen|me duele la barriga|dolor abdominal|dolor de barriga)$/, 'Dolor abdominal referido'],\n [/^(?:me duele el pecho|dolor de pecho|dolor en el pecho)$/, 'Dolor torácico referido'],\n [/^(?:tengo tos|tos)$/, 'Tos referida'],\n [/^(?:tengo fiebre|fiebre)$/, 'Sensación febril referida; temperatura no consignada'],\n [/^(?:tengo nauseas|nauseas)$/, 'Náuseas referidas'],\n [/^(?:tengo mareos?|mareos?)$/, 'Mareo referido']\n];\nexport function clinicalReview(region, answers={}) {\n const m=key(answers.motivo), i=key(answers.intensidad), a=key(answers.adicionales), t=key(answers.inicio), z=key(region);\n const reason=symptoms.find(([re])=>re.test(m))?.[1]||quoted(answers.motivo);\n const onset=/^hace\\s+(?:un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d+)\\s+(?:dia|dias|semana|semanas|mes|meses|ano|anos|hora|horas|minuto|minutos)$/.test(t) ? raw(answers.inicio).replace(/[.!?]+$/,'').toLocaleLowerCase('es-PE').replace(/^hace\\s+/,'')+' de evolución referida' : quoted(answers.inicio);\n const intensity=({leve:'Leve, según percepción del paciente',moderada:'Moderada, según percepción del paciente',moderado:'Moderada, según percepción del paciente',fuerte:'Intensa, según percepción del paciente',intensa:'Intensa, según percepción del paciente','muy fuerte':'Muy intensa, según percepción del paciente'})[i]||quoted(answers.intensidad);\n const associated=/^(?:no|ninguno|ninguna|no tengo mas sintomas|no tengo otros sintomas|sin otros sintomas|no tengo ninguna otra molestia)$/.test(a)?'No refiere otros síntomas':a==='no hay mayor molestia'?'No precisa síntomas asociados; refiere que no hay mayor molestia':quoted(answers.adicionales);\n const discordance=(/^(torax|pecho)$/.test(z)&&/^(?:me duele la espalda(?: baja)?|dolor (?:de|en la) espalda|dolor lumbar|lumbalgia|dorsalgia)$/.test(m))?'La región seleccionada es tórax, pero el relato refiere dolor de espalda. Verificar la localización con el paciente.':'';\n return {region:raw(region)||'No consignada',reason,onset,intensity,associated,discordance};\n}\nexport function clinicalSummary(region,answers){const r=clinicalReview(region,answers);return ['Región seleccionada: '+r.region,'Motivo de consulta: '+r.reason,'Tiempo de evolución: '+r.onset,'Intensidad referida: '+r.intensity,'Síntomas asociados: '+r.associated,r.discordance&&'Observación: '+r.discordance,'Pendiente de valoración profesional; no constituye diagnóstico'].filter(Boolean).join('. ')+'.';}\n";
const files=['public/app.js','server.mjs','public/sw.js'];
const original=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]));
const next={...original};
const modulePath='public/clinical-review.js';
if(fs.existsSync(modulePath)&&fs.readFileSync(modulePath,'utf8')!==moduleText)throw Error('El modulo clinico ya existe con contenido diferente; no se sobrescribira.');
function replace(f,re,s){if(!re.test(next[f]))throw Error('No se encontro el bloque esperado en '+f+' ('+re.source+')');next[f]=next[f].replace(re,()=>s);}
if(!next['public/app.js'].includes('PC4-REVISION-CLINICA-V1')){
 const review=`// PC4-REVISION-CLINICA-V1
function renderReview(){
 const r=clinicalReview(session.region,session.answers);
 const qu=$('language').value==='qu';
 const entries=[['Paciente',session.nombre||session.alias],['DNI',session.dni||'—']];
 if(qu){entries.push(['Zona confirmada',session.region],['Molestia',session.answers.motivo],['Inicio',session.answers.inicio],['Intensidad declarada',session.answers.intensidad],['Síntomas adicionales',session.answers.adicionales]);}
 else{entries.push(['Región anatómica seleccionada',r.region],['Motivo de consulta',r.reason],['Tiempo de evolución',r.onset],['Intensidad referida',r.intensity],['Síntomas asociados',r.associated]);if(r.discordance)entries.push(['Observación clínica',r.discordance]);}
 entries.push(['Ritmo de respuesta',userProfile.rhythm==='pausado'?'Pausado (>10s por pregunta)':'Normal (≤10s)'],['Correcciones registradas',String(userProfile.errorCount||0)]);
 details($('review'),entries);
 let correct=$('pc4ReviewCorrect');
 if(!correct){correct=document.createElement('button');correct.id='pc4ReviewCorrect';correct.type='button';correct.style.marginInlineEnd='12px';$('summarize').before(correct);correct.onclick=()=>{$('result').hidden=true;show(1);};}
 correct.textContent=qu?'Allinchay':'Corregir región o respuestas';
}`;
 replace('public/app.js',/^function renderReview\(\)\{[^\r\n]*\}/m,review);
 next['public/app.js']="import {clinicalReview} from './clinical-review.js';\n"+next['public/app.js'];
}
if(!next['server.mjs'].includes('PC4-REVISION-CLINICA-V1')){
 replace('server.mjs',/^function localSummary\(raw\)\{[^\r\n]*\}/m,`// PC4-REVISION-CLINICA-V1
function localSummary(raw){const c=clean(raw);return {mode:'simulacion',summary:clinicalSummary(c.region,c.answers),priority:'Pendiente de valoración del personal sanitario',disclaimer:'Resumen descriptivo de datos referidos; no constituye diagnóstico ni clasificación clínica.'};}`);
 next['server.mjs']="import {clinicalSummary} from './public/clinical-review.js';\n"+next['server.mjs'];
}
if(!next['public/sw.js'].includes("'/clinical-review.js'")){
 replace('public/sw.js',/const cache\s*=\s*['"][^'"\r\n]+['"]\s*;/,"const cache='triagevoz-pc4-revision-clinica-v1';");
 replace('public/sw.js',/const assets\s*=\s*\[/,"const assets=['/clinical-review.js',");
}
next[modulePath]=moduleText;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pc4-review-'));
try{for(const [f,c] of Object.entries(next)){const target=path.join(tmp,path.basename(f)+'.mjs');fs.writeFileSync(target,c);const r=spawnSync(process.execPath,['--check',target],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);}}finally{fs.rmSync(tmp,{recursive:true,force:true});}
const backup=path.join(path.dirname(root),'PC4_Respaldo_Revision_'+new Date().toISOString().replace(/[:.]/g,'-'));
for(const f of files){const dest=path.join(backup,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(f,dest);}
const existed=fs.existsSync(modulePath);
try{for(const [f,c] of Object.entries(next))fs.writeFileSync(f,c);}catch(e){for(const f of files)fs.writeFileSync(f,original[f]);if(!existed)fs.rmSync(modulePath,{force:true});throw e;}
console.log('Revision clinica instalada. Sintaxis validada. Respaldo: '+backup);
console.log('Respuestas originales y SQLite conservados. Sin commit ni push.');
