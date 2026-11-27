# TriageVoz Rural PC4 — Local y Railway con SQLite persistente

## Arquitectura: tres componentes, un proceso y un volumen

```
Usuarios — HTTPS — Railway (una réplica)
                   │
                   ├── FRONTEND: /public (HTML/CSS/JS, servido en /)
                   ├── BACKEND: /server.mjs (API /api/* y login)
                   └── BASE DE DATOS: volumen Railway montado en /data
                       └── /data/triagevoz.db (+ archivos SQLite WAL/SHM)
```

Los tres componentes están diferenciados por responsabilidad; **no se crean tres servicios Railway**. SQLite es un archivo en el volumen conectado al mismo contenedor Node.js. De este modo la aplicación usa un mismo origen HTTPS para navegador/API/cookie, sin CORS adicional.

## FASE 1 — probar en tu PC sin tocar la base actual

Requisitos: Node.js 24 y npm. Desde la carpeta raíz:

```
node --version
node --check server.mjs
node --check db/sqlite-store.mjs
npm test
node scripts/pc4-smoke-railway.mjs
npm start
```

Abrir http://127.0.0.1:4173 y verificar el formulario paciente, login, bandeja y revisión. El archivo local sigue siendo `data/triagevoz.db` (salvo `SQLITE_FILE` definido en `.env`). La prueba smoke inicia un servidor temporal con una **base SQLite temporal diferente**, envía un caso ficticio, reinicia el servidor y confirma que se mantiene; elimina la base temporal al finalizar. No usa tu DB local.

`GET http://127.0.0.1:4173/healthz` debe devolver `{"ok":true}`.

### Si hay error

No hagas `git push` aún. Revisa la salida exacta de npm test y de smoke, y conserva el respaldo creado por el instalador. No borres la carpeta `data`.

## FASE 2 — cuando FASE 1 funcione, publicar en GitHub

```
git status
git add server.mjs db/sqlite-store.mjs Dockerfile .dockerignore scripts/pc4-smoke-railway.mjs docs/DESPLIEGUE_PC4_LOCAL_Y_RAILWAY.md docs/VARIABLES_RAILWAY_EJEMPLO.txt
git commit -m "deploy: preparar PC4 local y Railway con SQLite persistente"
git push origin main
```

No subas `data/triagevoz.db`, `.env`, respaldos, ni claves API. Revisa el resultado de GitHub Actions: debe estar verde.

## FASE 3 — Railway

1. Crea un proyecto en https://railway.com y conecta **GitHub / CeSaRLoPeZArTeAgA/PC4_IHC_Grup10**, rama `main`.
2. Crea **un servicio** llamado `triagevoz-pc4`. Railway detectará el `Dockerfile` y construirá Node 24. Si solicita carpeta raíz, usa `/`.
3. Antes del primer arranque, **añade un Volume** al servicio con **mount path EXACTO `/data`**. NO crees un servicio SQLite separado y NO montes `/app/data` si usas `/data`.
4. En **Variables**, configura `SEED_DEMO_CASES=0`, `PC4_DOCTOR_PASSWORD=<contraseña aleatoria de al menos 14 caracteres>`, `HOST=0.0.0.0`. `RAILWAY_ENVIRONMENT` y `RAILWAY_VOLUME_MOUNT_PATH` son automáticas al desplegar y montar volumen; `PORT` también lo asigna Railway. No es necesario establecer `SQLITE_FILE` en Railway: el código lo deriva del volumen.
5. En **Settings**, configura **Start Command** = `npm start` (el Dockerfile también lo incluye), **Healthcheck Path** = `/healthz`, **Replicas = 1** y **Deploy**. Crea un dominio público HTTPS en **Networking**.
6. Prueba `https://tu-dominio/healthz` y luego la pantalla inicial. Usa únicamente identidades y síntomas FICTICIOS.
7. Habilita **Backups del volumen** desde Railway. Para SQLite no uses varias réplicas del mismo archivo; cuando sea necesario escalar, migra a PostgreSQL.

### Por qué no incluimos railway.json

Según la documentación actual de Railway (26 nov 2026), la antigua configuración por `railway.json`/`railway.toml` está deprecada y las nuevas aplicaciones deben preferir la configuración Dashboard o Infrastructure as Code. Para minimizar cambios usamos un Dockerfile, variables y ajustes del Dashboard. No es necesario usar Railway CLI para el primer despliegue.

### Advertencias importantes de seguridad

- Este prototipo incluye API pública de búsquedas por DNI y recuperación de nombres. **No es apto para recopilar datos personales reales por Internet.** Antes de un servicio real requiere identidad verificada, permisos por paciente, políticas de privacidad, límites por IP, sesión segura y auditoría.
- El backend exige una contraseña inicial `PC4_DOCTOR_PASSWORD` de 14+ caracteres al arrancar en Railway; se usa únicamente **cuando crea las cuentas de la base por primera vez**. Si la BD ya existe, esa variable no sustituye las claves guardadas previamente.
- No copies automáticamente la BD de Windows a la nube: contiene registros ficticios de prueba y puede arrastrar claves de demostración; inicia con una BD nueva en `/data`.
- La base de Railway y la de Windows serán **independientes**. Un `git push` actualiza código, NO copia datos ni sincroniza el contenido de SQLite.
- Mantén **una sola réplica** en Railway; SQLite usa WAL y no debe montarse simultáneamente como DB distribuida.
- Sin el volumen, el proceso falla deliberadamente para impedir que se guarden datos en almacenamiento temporal.

## Directorios

| Componente | En Windows | En Railway |
|---|---|---|
| Frontend | `public/` -> `http://127.0.0.1:4173/` | `public/` -> `https://...railway.app/` |
| Backend | `server.mjs` -> `127.0.0.1:4173` | `server.mjs` -> `0.0.0.0:$PORT` |
| SQLite | `data/triagevoz.db` | `/data/triagevoz.db` |
| API | `/api/*` | `/api/*` (mismo dominio) |

## Documentación Railway

- https://docs.railway.com/volumes
- https://docs.railway.com/volumes/backups
- https://docs.railway.com/builds/dockerfiles
- https://docs.railway.com/config-as-code
- https://railpack.com/languages/node
