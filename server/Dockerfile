# Общий API-сервер. Сборка из корня репозитория: docker compose build server
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY web/package.json ./web/package.json
COPY server ./server
RUN npm ci --workspace server --include-workspace-root=false --no-audit --no-fund
ENV NODE_ENV=production
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:4000/api/health || exit 1
CMD ["npm", "run", "start:prod", "-w", "server"]
