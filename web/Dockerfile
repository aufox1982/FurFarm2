# Web-клиент: сборка Vite + nginx, /api проксируется на сервер
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY server/package.json ./server/package.json
COPY web ./web
RUN npm ci --workspace web --include-workspace-root=false --no-audit --no-fund && npm run build -w web

FROM nginx:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
