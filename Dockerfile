# Solo para Railway: la ejecución local sigue usando npm start.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs assistant.mjs gemini-api.mjs ./
COPY db/ ./db/
COPY public/ ./public/
COPY data/casos-ficticios.json ./data/casos-ficticios.json
COPY data/triagevoz.inicial.db ./data/triagevoz.inicial.db
EXPOSE 4173
CMD ["npm", "start"]
