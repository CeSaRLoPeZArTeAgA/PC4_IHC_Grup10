# Grabaciones revisadas
No hay audios de pacientes ni grabaciones inventadas. Para agregar una pregunta fija grabada por un hablante competente, guarde WAV PCM mono en `es/` o `qu/` con nombre SHA-256 del UTF-8 `idioma + '\n' + texto exacto`. Use `node scripts/voice-asset-key.mjs qu "texto"`. El backend prioriza estos audios sobre los modelos. No coloque material clínico ni datos personales aquí.

`es-static/`: audios sintéticos eSpeak es-la de frases fijas de interfaz, no grabaciones humanas ni datos clínicos. Prioridad local después de grabaciones revisadas.
