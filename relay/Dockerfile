# Cloud Run: gcloud run deploy pip-live-relay --source relay --region us-central1 --allow-unauthenticated
FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.mjs ./
ENV PORT=8080
CMD ["node", "server.mjs"]
