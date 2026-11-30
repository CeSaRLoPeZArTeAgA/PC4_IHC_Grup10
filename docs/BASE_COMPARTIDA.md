# Base de datos inicial compartida de TriageVoz Rural (datos ficticios)

## Estado validado
La plantilla `data/triagevoz.inicial.db` se generó desde la base SQLite local mediante una copia de seguridad consistente, incluyendo los datos que estaban en el WAL. Contiene 24 triajes, 19 respuestas, 4 cuentas de demostración y 5 perfiles. Las pruebas de integridad y de claves foráneas fueron satisfactorias.

## Reglas
La aplicación copia `data/triagevoz.inicial.db` a `data/triagevoz.db` solo si esta última no existe y se está ejecutando localmente. Para utilizar una ruta local personalizada de `SQLITE_FILE`, establecer `PC4_SEED_BASE=1`. Para omitir la copia incluso en local, establecer `PC4_SEED_BASE=0`. No sobrescribe bases existentes. Git versiona la plantilla, **no** la base de trabajo ni sus archivos `-wal`/`-shm`.

## Para los compañeros
1. Clonar o actualizar el repositorio con `git pull`.
2. Utilizar Node.js 24 (o una versión compatible con `node:sqlite`).
3. Ejecutar `npm ci` y `npm start`.
4. Para sustituir una base de trabajo antigua, detener el servidor y respaldar juntos `data/triagevoz.db`, `data/triagevoz.db-wal` y `data/triagevoz.db-shm` (si existen), antes de renombrarlos o retirarlos. En el próximo arranque se usará la plantilla. Nunca hacer esto sin respaldo.

## Railway
El Dockerfile incluye la plantilla para que los archivos del proyecto estén completos. Sin embargo, la inicialización automática de esta plantilla está **desactivada en Railway**: los entornos públicos deben crear una BD nueva en su volumen, con la contraseña segura definida en `PC4_DOCTOR_PASSWORD`. Un volumen existente nunca se sobrescribe. **La plantilla incluye contraseñas académicas de demostración**, por lo que no debe usarse como base productiva.

## Alcance
Clonar una misma base de inicio no equivale a una BD compartida en tiempo real. Los cambios que un compañero introduzca localmente no se sincronizarán por Git. Para sincronización real, todos deben acceder a un backend central con persistencia.
