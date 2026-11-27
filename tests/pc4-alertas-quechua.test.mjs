import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {translateUiText} from '../public/i18n-dictionary.js';

const read=name=>readFile(new URL(`../public/${name}`,import.meta.url),'utf8');

test('PC4: mensajes obligatorios y errores traducidos al quechua',()=>{
 const errors={
  'Ingrese su contraseña.':'Pakay rimayta qillqay.',
  'Seleccione un profesional de salud.':'Huk hampiqta akllay.',
  'Ingrese el DNI (8 dígitos).':'DNI yupayta qillqay (8 yupay).',
  'El DNI debe contener exactamente 8 dígitos.':'DNIqa 8 yupayniyuq kanan.',
  'Credenciales incorrectas.':'Haykunapa willakuyqa pantasqam.',
  'Usuario o contraseña incorrectos.':'Hampiqpa sutin utaq pakay rimaynin pantasqam.',
  'Primero registra tu DNI y nombre.':'Ñawpaqta DNIta sutiykitapas qillqay.',
 };
 for(const [es,qu] of Object.entries(errors)){
  assert.equal(translateUiText(es,'qu'),qu);
  assert.equal(translateUiText(es,'es'),es);
 }
});

test('PC4: validación personalizada evita aviso nativo y ofrece modal de cancelación',async()=>{
 const i18n=await read('i18n.js');
 const nav=await read('navigation.js');
 assert.match(i18n,/addEventListener\('invalid'/);
 assert.match(i18n,/event\.preventDefault\(\)/);
 assert.match(i18n,/doctorLoginForm/);
 assert.match(i18n,/patientIdForm/);
 assert.match(i18n,/reviewForm/);
 assert.match(i18n,/window\.triageConfirm=/);
 assert.match(i18n,/pc4AppAlertDialog/);
 assert.match(nav,/await \(window\.triageConfirm/);
});
