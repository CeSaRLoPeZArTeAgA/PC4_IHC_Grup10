# Solo para Railway: la ejecución local sigue usando npm start.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs assistant.mjs gemini-api.mjs voice-service.mjs live-stt.mjs ./
COPY voice-assets/ ./voice-assets/
COPY db/ ./db/
COPY public/ ./public/
COPY data/casos-ficticios.json ./data/casos-ficticios.json
COPY data/triagevoz.inicial.db ./data/triagevoz.inicial.db
EXPOSE 4173
CMD ["npm", "start"]
