import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const load=async file=>fs.readFile(new URL('../public/'+file,import.meta.url),'utf8');
test('PC4: cancelar disponible al final de identificación, preferencias y formulario',async()=>{
 const nav=await load('navigation.js');
 for(const id of ['cancelarIdentidad','cancelarOpciones','cancelarPaciente'])assert.ok(nav.includes(id));
 assert.ok(nav.includes("get('patientIdForm').reset()"));
 assert.ok(nav.includes('patientIdentity=null'));
 assert.ok(nav.includes("render('welcome')"));
 assert.ok(nav.includes("get('globalBack').hidden=next==='welcome'||"));
});
test('PC4: la cancelación descarta datos locales y protege casos enviados',async()=>{
 const app=await load('app.js');const nav=await load('navigation.js');const vui=await load('vui.js');
 assert.ok(app.includes('window.triageResetPatientDraft='));
 assert.ok(app.includes("$('restart').click()"));
 assert.ok(nav.includes("page==='form'&&!get('p5').hidden"));
 assert.ok(vui.includes('window.triageVoiceCanCancel=()=>!busy&&voiceReceipt.hidden'));
 assert.ok(vui.includes('window.triageVoiceReset='));
 assert.ok(!nav.includes('/api/cases/delete'));
});
