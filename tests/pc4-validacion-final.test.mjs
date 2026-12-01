import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newSession,replyTo} from '../assistant.mjs';
import {clinicalReview,clinicalSummary} from '../public/clinical-review.js';
async function completed(){let r=newSession('es');for(const text of ['dolor de cabeza','desde ayer','moderado','sin otros síntomas'])r=await replyTo({session:r.session,text});assert.equal(r.complete,true);return r;}
test('PC4: confirmación natural, explícita y sin falsos positivos',async()=>{for(const text of ['sí, confirmo','sí confirmo','confirmo','sí']){const s=await completed();const r=await replyTo({session:s.session,text});assert.equal(r.route,'confirmacion',text);}for(const text of ['sí, pero quiero corregir','no, confirmo','confirmo que no es correcto']){const s=await completed();const r=await replyTo({session:s.session,text});assert.notEqual(r.route,'confirmacion',text);}});
test('PC4: resumen técnico conserva región y discrepancia',()=>{const r=clinicalReview('Tórax',{motivo:'DOLOR DE CABEZA FRONTAL.',inicio:'HACE DOS SEMANAS Y MEDIA.',intensidad:'MUY FUERTE.',adicionales:'NO, NO TENGO MÁS MOLESTIA.'});assert.match(r.reason,/Cefalea.*frontal/i);assert.match(r.onset,/17–18/);assert.match(r.associated,/No refiere molestias adicionales/);assert.match(r.discordance,/Discordancia/);assert.match(clinicalSummary('Tórax',{motivo:'Molestia de prueba'}),/Región anatómica seleccionada: Torácica/);});
test('PC4: agradecimiento no avanza la entrevista',async()=>{const s=newSession('es');const r=await replyTo({session:s.session,text:'Gracias.'});assert.equal(r.index,0);assert.deepEqual(r.slots,{});});
// PC4-CONFIRMACION-NATURAL-V2: el paciente confirma con frases naturales (voz o texto) en español y quechua.
test('PC4: confirmación con frases naturales y aviso claro si no se entiende',async()=>{
 for(const text of ['Sí, es correcto','Sí, está bien','de acuerdo','así es','ok','Confirmo la información']){const s=await completed();const r=await replyTo({session:s.session,text});assert.equal(r.route,'confirmacion',text);}
 for(const text of ['Ari, allinmi','Ari, chiqapmi','Arí.']){let r=newSession('qu');for(const a of ['Umay nanawan','Qayna punchaw','Chawpi','Mana'])r=await replyTo({session:r.session,text:a,lang:'qu'});r=await replyTo({session:r.session,text,lang:'qu'});assert.equal(r.route,'confirmacion',text);}
 for(const text of ['está mal','sí, falta algo','sin cambios']){const s=await completed();const r=await replyTo({session:s.session,text});assert.notEqual(r.route,'confirmacion',text);assert.match(r.reply,/responde «sí» o «confirmo»/,text);}
});
