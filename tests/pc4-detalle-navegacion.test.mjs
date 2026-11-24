import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
test('PC4: detalle médico sin Regresar global ni botón Salir independiente',()=>{
 const html=read('public/index.html');
 const app=read('public/app.js');
 assert.ok(html.includes('id="doctorDetailBack"'));
 assert.ok(!html.includes('id="doctorDetailExit"'));
 assert.ok(app.includes('doctorSyncDetailControls(true)'));
 assert.ok(app.includes('doctorSyncDetailControls(false)'));
 assert.ok(app.includes('globalBack.hidden=Boolean(inDetail)'));
 assert.ok(!app.includes("$('doctorDetailExit').onclick"));
});
test('PC4: Cerrar sesión se mueve de encabezado a fila de botones y conserva su evento',()=>{
 const nav=read('public/navigation.js');
 const app=read('public/app.js');
 const css=read('public/styles.css');
 assert.ok(nav.includes("logout.id='doctorLogout'"));
 assert.ok(nav.includes("logout.onclick=()=>render('welcome')"));
 assert.ok(app.includes('logout.parentElement!==target'));
 assert.ok(app.includes('target.append(logout)'));
 assert.ok(css.includes('#doctor .doctor-detail-actions #doctorLogout'));
 assert.ok(css.includes('flex:0 1 240px'));
});
