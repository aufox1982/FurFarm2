FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY server ./server
COPY web/package.json ./web/package.json
RUN npm ci --workspace server --include-workspace-root=false
ENV NODE_ENV=production
EXPOSE 4000
CMD ["npm", "run", "start", "-w", "server"]
