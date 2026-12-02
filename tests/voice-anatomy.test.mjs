import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectAnatomy,resolveAnatomy,canonicalRegion,regionName} from '../public/voice-anatomy.js';
import {newSession,replyTo,confirmedSession} from '../assistant.mjs';
const turn=(s,text,extra={})=>replyTo({session:s.session,text,...extra});
const click=(s,region)=>turn(s,'',{regionOnly:true,region});
test('V4.2: detección española de variantes y lateralidad',()=>{
 for(const [text,z] of [['Me duele la cabeza','Cabeza'],['Dolor abdominal','Abdomen'],['Dolor lumbar','Espalda baja (lumbar)'],['Me duele la rodilla derecha','Pierna derecha'],['Me duele la mano izquierda','Brazo izquierdo'],['Me duele la nuca','Nuca']])assert.equal(detectAnatomy(text).region,z,text);
});
test('V4.2: detección quechua y normalización',()=>{
 for(const [text,z] of [['Umaymi nanawan','Cabeza'],['Wiksay nanawan','Abdomen'],['Wasa uranpi nanawan','Espalda baja (lumbar)'],['Paña makiy nanawan','Brazo derecho'],['Lluq’i chaki nanawan','Pierna izquierda']])assert.equal(detectAnatomy(text).region,z,text);
 assert.equal(regionName('Brazo derecho','qu'),'Paña maki');
});
test('V4.2: no supone zona negada, lateralidad ni altura',()=>{
 assert.equal(detectAnatomy('No me duele la cabeza').region,'');
 assert.equal(detectAnatomy('No sé si es el abdomen').region,'');
 assert.equal(detectAnatomy('Me duele la pierna').candidates.length,2);
 assert.equal(detectAnatomy('Me duele la espalda').candidates.length,2);
 assert.equal(detectAnatomy('Me duele la cabeza y el abdomen').candidates.length,2);
 assert.equal(detectAnatomy('No es la cabeza sino el abdomen').region,'Abdomen');
 assert.equal(canonicalRegion('Zona inventada'),'');
});
test('V4.2: no reemplaza selección manual ni principal con síntomas asociados',()=>{
 assert.deepEqual(resolveAnatomy({region:'Cabeza',source:'manual',text:'Me duele el abdomen',index:0}).candidates,['Abdomen']);
 assert.equal(resolveAnatomy({region:'Cabeza',source:'speech',text:'También me duele el abdomen',index:3}).region,'Cabeza');
 assert.equal(resolveAnatomy({region:'Cabeza',source:'manual',text:'La zona correcta es el abdomen',index:2}).region,'Abdomen');
});
test('V4.2: click inicial no inventa síntomas ni avanza pregunta',async()=>{
 let r=newSession('es');r=await click(r,'Abdomen');assert.equal(r.region,'Abdomen');assert.equal(r.route,'region_actualizada');assert.equal(r.index,0);assert.deepEqual(r.slots,{});
 r=await turn(r,'Me duele el abdomen');assert.equal(r.index,1);assert.equal(r.region,'Abdomen');
});
test('V4.2: voz marca zona, click la corrige sin consumir duración ni borrar relato',async()=>{
 let r=newSession('es');r=await turn(r,'Me duele la cabeza');assert.equal(r.region,'Cabeza');assert.equal(r.index,1);
 const motive=r.slots.motivo;r=await click(r,'Abdomen');assert.equal(r.region,'Abdomen');assert.equal(r.index,1);assert.equal(r.slots.motivo,motive);
 r=await turn(r,'Desde ayer');r=await turn(r,'Leve');r=await turn(r,'No');assert.equal(r.complete,true);assert.match(r.reply,/Abdomen/);assert.match(r.reply,/Cefalea/);
 r=await turn(r,'sí');assert.equal(confirmedSession(r.session).region,'Abdomen');
 const denied=await click(r,'Cabeza');assert.equal(denied.region,'Abdomen');assert.equal(denied.route,'region_bloqueada');
});
test('V4.2: corrección explícita por voz no se guarda como intensidad o inicio',async()=>{
 let r=newSession('es');r=await turn(r,'Me duele la cabeza');r=await turn(r,'No es la cabeza sino el abdomen');assert.equal(r.region,'Abdomen');assert.equal(r.index,1);assert.equal(r.route,'region_actualizada');assert.equal(r.slots.inicio,undefined);
});
test('V4.2: quechua, región vacía, selección inválida y reinicio',async()=>{
 let r=newSession('qu');r=await turn(r,'Umaymi nanawan',{lang:'qu'});assert.equal(r.region,'Cabeza');r=await click(r,'Brazo derecho');assert.match(r.reply,/Paña maki/);assert.equal(r.index,1);
 r=await click(r,'invalida');assert.equal(r.route,'region_invalida');assert.equal(r.region,'Brazo derecho');r=await click(r,'');assert.equal(r.region,'');r=await turn(r,'reiniciar');assert.equal(r.region,'');assert.equal(r.index,0);
});
test('V4.2: una alarma conserva el comportamiento de seguridad',async()=>{
 let r=newSession('es');r=await turn(r,'Dolor de pecho');assert.equal(r.route,'seguridad');assert.equal(r.ended,true);assert.equal(r.region,'Tórax');r=await click(r,'Abdomen');assert.equal(r.route,'region_bloqueada');assert.equal(r.region,'Tórax');
});
