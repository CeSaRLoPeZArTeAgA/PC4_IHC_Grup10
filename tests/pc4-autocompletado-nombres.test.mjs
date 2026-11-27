import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import {normalizarNombre} from '../public/name-autocomplete.js';

const tmp = path.join(os.tmpdir(), 'pc4-autocomplete-' + crypto.randomUUID() + '.json');
const makeCase = (code,dni,nombre) => ({
  id:crypto.randomUUID(), code, dni, nombre, alias:nombre, region:'Cabeza',
  answers:{motivo:'Prueba',inicio:'Hoy',intensidad:'Leve',adicionales:'No'},
  summary:'Registro de prueba',priority:'Pendiente',status:'enviado',
  createdAt:new Date().toISOString(),replies:[]
});
await fs.writeFile(tmp, JSON.stringify([
  makeCase('AUTOCOMP01','12345678','Julio Quispe Silva'),
  makeCase('AUTOCOMP02','12345678','Julio Quispe Silva'),
  makeCase('AUTOCOMP03','87654321','Juliana Torres Rojas'),
]));
process.env.STORAGE_FILE = tmp;
const {handler} = await import('../server.mjs');
const server = http.createServer(handler);
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => {await new Promise(resolve=>server.close(resolve));await fs.rm(tmp,{force:true});});

test('PC4: el nombre se convierte a MAYÚSCULAS, incluidas las tildes', () => {
  assert.equal(normalizarNombre('julio quispe silva'),'JULIO QUISPE SILVA');
  assert.equal(normalizarNombre('María Ñusta'),'MARÍA ÑUSTA');
});

test('PC4: autocompletado solo para el DNI indicado y sin duplicados', async () => {
  const url = (dni,q) => `${base}/api/patients/name-suggestions?dni=${dni}&q=${encodeURIComponent(q)}`;
  const first = await fetch(url('12345678','ju'));
  assert.equal(first.status,200);
  assert.deepEqual(await first.json(),['JULIO QUISPE SILVA']);
  assert.deepEqual(await (await fetch(url('12345678','ma'))).json(),[]);
  assert.deepEqual(await (await fetch(url('99999999','ju'))).json(),[]);
  assert.equal((await fetch(url('1234','ju'))).status,422);
  assert.deepEqual(await (await fetch(url('12345678','j'))).json(),[]);
});

test('PC4: el autocompletado se integra con formulario, navegación y caché', async () => {
  const folder = new URL('../public/',import.meta.url);
  const [nav,sw,css] = await Promise.all(['navigation.js','sw.js','styles.css'].map(file=>fs.readFile(new URL(file,folder),'utf8')));
  assert.match(nav, /patientNameSuggestions/);
  assert.match(nav, /mountPatientNameAutocomplete\(\)/);
  assert.match(sw, /\/name-autocomplete\.js/);
  assert.match(css, /patient-name-suggestions/);
});
