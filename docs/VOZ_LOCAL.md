# PC4 — Voz centralizada: instalación y validación local (Windows)

Versión de evaluación académica. No usar datos reales de pacientes. No desplegar aún.

## Requisitos
- Node.js 24 recomendado (mínimo 22.13); Python 3.11 o 3.12; FFmpeg en PATH; navegador moderno.
- Instalar, si faltan, desde https://nodejs.org/, https://www.python.org/downloads/ y https://ffmpeg.org/download.html. En Windows se puede usar `winget install Gyan.FFmpeg` y reabrir PowerShell.
- Clave Gemini propia y acceso a modelos de audio y TTS. Groq opcional para español. Las API pueden generar cargos; no se incluyen claves.

## Instalación nueva
1. Extraer el ZIP en una carpeta independiente de la original. Abrir PowerShell en la raíz.
2. `node -v`, `npm -v`, `ffmpeg -version`, `py -3.11 --version` (o 3.12).
3. `npm ci` y `npm test` (con FFmpeg disponible no deben omitirse pruebas de audio).
4. `Copy-Item .env.example .env` solo si no existe `.env`. Editar con `notepad .env`. Configurar GEMINI_API_KEY, GEMINI_AUDIO_MODEL (por defecto gemini-2.5-flash; verificar disponibilidad en /api/gemini/models) y GEMINI_TTS_MODEL. No copiar claves al frontend ni compartirlas.
5. Para quechua dinámico, en `.env` añadir/descomentar `VOICE_QU_TTS_URL=http://127.0.0.1:8765/speak`. Mantener `VOICE_QU_GEMINI_EXPERIMENTAL` sin activar.
6. Crear entorno: `py -3.11 -m venv .venv` (o 3.12). Instalar: `.\.venv\Scripts\python.exe -m pip install -r voice-engine\requirements.txt`. La primera ejecución descarga el modelo y requiere conexión, disco y RAM suficientes. No se incluye el modelo ni su entorno.
7. Terminal 1: `.\.venv\Scripts\python.exe voice-engine\quechua_tts.py`. Esperar a que el proceso muestre `Motor quechua listo`. Mantener la terminal abierta. El modelo es facebook/mms-tts-quz (Cusco), CC BY-NC 4.0, solo usos permitidos por la licencia. No representa validación lingüística.
8. Terminal 2: `npm start`. Abrir http://localhost:4173 y autorizar micrófono. Si estaba abierta una versión anterior, recargar y, si persiste, eliminar el service worker antiguo desde DevTools > Application > Service Workers. No borrar SQLite.

## Actualización de proyecto existente
Usar el ZIP de parche y su APLICAR_VOZ_LOCAL.mjs. Detener Node antes de aplicarlo. El instalador verifica huellas de archivos originales, respalda archivos modificados y no toca .env ni data/ ni .git. Después, seguir los pasos 2, 3 y 5–8 de arriba; conservar claves y configuración. No ejecutar instaladores antiguos incluidos en tu proyecto. Si hay diferencias, no forzar; revisar el conflicto.

## Pruebas manuales de aceptación
- En español: activar lectura de instrucciones, dictar región corporal, contestar preguntas, revisar resumen y cancelar/enviar usando datos ficticios.
- En quechua: repetir los pasos con un hablante de la variedad objetivo. Confirmar transcripción literal y pronunciación de cada pregunta; no debe hablar en español automáticamente. Verificar también asistente libre y repetición de audio.
- Denegar permiso de micrófono, simular desconexión, detener el motor Python, probar cambio de idioma durante captura, cancelar triaje y verificar que se libera el micrófono. Debe permitir texto y mostrar aviso localizado.
- Repetir en Chrome, Edge, Firefox; Android y Safari iOS requieren HTTPS para probar desde otro dispositivo. localhost de un teléfono es el propio teléfono, no la PC. No exponer el servidor de pruebas sin protección.
- Comprobar historial por fechas/DNI y bandeja del personal de salud con registros ficticios; no cambiar estructura de la BD.
- Registrar navegador, idioma, texto esperado, transcripción, latencia, éxito/error y observaciones. Las pruebas unitarias no verifican precisión acústica ni calidad de pronunciación real.

## Alcance
STT Gemini y TTS Gemini/MMS se probaron mediante simulaciones de proveedor. FFmpeg convierte audio real de cuatro contenedores en las pruebas. No se incluyen audios de hablantes validados: voice-assets contiene la estructura para incorporarlos. No se ha validado el modelo Python con voz real ni se garantiza disponibilidad de modelos o cuotas. El Dockerfile instala FFmpeg, pero no ejecuta Python: para Railway, posteriormente habrá que desplegar el motor quechua como servicio privado y configurar su URL y token. No realizar push ni despliegue hasta aprobar pruebas locales.
