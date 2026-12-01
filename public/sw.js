const cache='triagevoz-pc4-historial-resumen-v52-regresar-unico-v1-salir-historial-v1-botones-inferiores-v1-bandeja-cinco-filas-v1-responsive-v1-responsive-v2-buscador-medico-v1-buscador-v2-buscador-v3-buscador-v4-historial-fechas-v1-fotos-v1-camara-v1-fotos-voz-v1'; // PC4-BANDEJA-CINCO-FILAS-V1
const assets=['/clinical-review.js','/','/index.html','/app.js','/vui.js','/navigation.js','/name-autocomplete.js','/i18n.js','/i18n-dictionary.js','/personality.js','/personality-ui.js','/styles.css','/doctor-avatar.jpg','/icon.svg','/icono-idiomas-aq.png','/manifest.webmanifest'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cache).then(store=>store.addAll(assets)));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key!==cache).map(key=>caches.delete(key))
  )));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).pathname.startsWith('/api/'))return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
});

// PC4-RESPONSIVE-V1

// PC4-RESPONSIVE-V2
