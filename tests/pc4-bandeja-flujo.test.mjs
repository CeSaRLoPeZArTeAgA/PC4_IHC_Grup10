import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const ROOT=path.resolve(import.meta.dirname,'..');
const read=rel=>fs.readFileSync(path.join(ROOT,rel),'utf8');
test('PC4: dos contenedores, detalle separado y controles de navegación médica',()=>{
 const html=read('public/index.html');
 for(const id of ['doctorBoard','doctorDetail','answeredRoomList','roomList','doctorAttendedCount','doctorPendingCount','doctorDetailBack','caseDetails','replyHistory']){
  assert.match(html,new RegExp(`id="${id}"`));
 }
 assert.ok(html.indexOf('id="answeredRoomList"')<html.indexOf('id="roomList"'),'Los atendidos aparecen primero');
 assert.doesNotMatch(html,/Demostración de dos roles mediante un servidor/);
 assert.doesNotMatch(html,/id="doctorDetailExit"/);
 const nav=read('public/navigation.js');
 assert.doesNotMatch(nav,/Prototipo académico con datos ficticios\. No sustituye una evaluación médica\./);
 assert.doesNotMatch(nav,/Cuentas ficticias de demostración; no es un sistema clínico real\./);
 assert.match(nav,/triageDoctorDetailIsOpen/);
 assert.match(nav,/triageDoctorReset/);
});
test('PC4: respuesta médica se guarda en servidor, vuelve a bandeja y refresca grupos',()=>{
 const code=read('public/app.js');
 assert.match(code,/const attended=rooms\.filter\(r=>Number\(r\.repliesCount\)>0\)/);
 assert.match(code,/const pending=rooms\.filter\(r=>Number\(r\.repliesCount\)===0\)/);
 assert.match(code,/await jsonPost\('\/api\/cases\/reply'/);
 assert.match(code,/doctorGoBoard\(\{refresh:false\}\)/);
 assert.match(code,/await loadRooms\(\)/);
 assert.match(code,/\$\('doctorReplyCompose'\)\.hidden=attended/);
 assert.match(code,/\$\('replyHistorySection'\)\.hidden=!attended/);
});
