import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const ROOT=path.resolve(import.meta.dirname,'..');
const read=rel=>fs.readFileSync(path.join(ROOT,rel),'utf8');
test('PC4: bandeja con Regresar y Cerrar sesión alineados, sin Regresar superior',()=>{
 const html=read('public/index.html'),app=read('public/app.js'),css=read('public/styles.css');
 assert.match(html,/id="doctorBoardBack"/);
 assert.match(html,/class="doctor-board-actions"/);
 assert.match(app,/const target=inDetail\?actions:boardActions/);
 assert.match(app,/doctorBoardBack'\)\.onclick=\(\)=>window\.triageNavigate\?\.\('welcome'\)/);
 assert.match(css,/body\[data-screen="doctor"\] #globalBack/);
 assert.match(css,/#doctor \.doctor-board-actions #doctorLogout/);
 assert.match(css,/#doctor \.doctor-board-actions #doctorBoardBack/);
});
test('PC4: detalles mantienen regreso a bandeja y cierre de sesión',()=>{
 const html=read('public/index.html'),nav=read('public/navigation.js'),app=read('public/app.js');
 assert.match(html,/id="doctorDetailBack"/);
 assert.doesNotMatch(html,/id="doctorDetailExit"/);
 assert.match(app,/const target=inDetail\?actions:boardActions/);
 assert.match(nav,/logout\.onclick=\(\)=>render\('welcome'\)/);
 assert.match(app,/doctorGoBoard\(\{refresh=true\}/);
});
