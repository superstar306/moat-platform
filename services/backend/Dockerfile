# Build context is the repository root: docker build -f services/backend/Dockerfile .
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY services/backend ./services/backend
RUN npm ci --workspaces --include-workspace-root \
 && npm install --no-save ts-node typescript @types/node
ENV NODE_ENV=production
EXPOSE 3100
USER node
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://localhost:3100/health || exit 1
CMD ["npx", "ts-node", "-P", "services/backend/tsconfig.json", "services/backend/src/main.ts"]
