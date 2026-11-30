# TriageVoz Rural — PC4

Proyecto académico de Interacción Humano-Computadora, CC451, Grupo 10, Universidad Nacional de Ingeniería, 2026-II.

## Instalación local

Requiere Node.js 24 (recomendado), Git y un navegador moderno. Desde la raíz:

```powershell
npm ci
npm start
```

Abre http://localhost:4173. Para servicios de IA, copia .env.example a .env y configura las claves privadas de Groq y Gemini según la plantilla. No publiques .env. El micrófono requiere permiso del navegador.

## Funcionalidades

- Identificación del paciente mediante DNI y nombre, autocompletado y consulta de triajes.
- Formulario táctil de cuatro pasos, entrevista por voz y texto, silueta corporal, accesibilidad y español/quechua experimental.
- Revisión clínica descriptiva y refinamiento opcional con IA; no constituye diagnóstico.
- Acceso del personal de salud, bandeja de casos pendientes y atendidos y respuesta profesional revisada.
- Persistencia SQLite, con plantilla inicial compartida para nuevas instalaciones locales.

## Arquitectura

- public/: interfaz PWA, accesibilidad, traducciones y voz.
- server.mjs, assistant.mjs, gemini-api.mjs: backend y servicios conversacionales.
- db/: persistencia SQLite.
- data/triagevoz.inicial.db: plantilla versionada; data/triagevoz.db: base de trabajo local no versionada.
- tests/: pruebas de regresión; scripts/: utilidades vigentes.
- docs/: configuración de base compartida y despliegue.

## Pruebas

```powershell
npm test
node scripts/pc4-smoke-railway.mjs
```

## Despliegue

Consulta [despliegue local y Railway](docs/DESPLIEGUE_PC4_LOCAL_Y_RAILWAY.md), [base compartida](docs/BASE_COMPARTIDA.md) y [variables de Railway](docs/VARIABLES_RAILWAY_EJEMPLO.txt). Railway requiere un volumen persistente y variables secretas; no presupongas que se ha desplegado.

## Seguridad y alcance

Prototipo académico: usa exclusivamente datos ficticios. No introducir datos clínicos reales ni publicar claves API. La normalización y las respuestas de IA requieren revisión humana; no son diagnóstico ni tratamiento. El soporte de quechua es experimental. Licencia MIT.
