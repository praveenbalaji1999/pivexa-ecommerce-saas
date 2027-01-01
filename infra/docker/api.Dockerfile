# PIVEXA TECHNOLOGIES — NestJS API Multi-Stage Production Dockerfile
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/api-contracts/package.json packages/api-contracts/
COPY packages/tsconfig/package.json packages/tsconfig/
COPY apps/api/package.json apps/api/
COPY database/prisma/schema.prisma database/prisma/

RUN npm ci --workspace=@pivexa/api-contracts --workspace=@pivexa/api --include-workspace-root

COPY packages/ packages/
COPY apps/api/ apps/api/
COPY database/ database/

ENV DATABASE_URL="postgresql://pivexa:build@localhost:5432/pivexa_db?schema=public"
RUN npm run db:generate \
  && npm run build --workspace=@pivexa/api-contracts \
  && npm run build:api

FROM node:24-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S pivexa && adduser -S pivexa -G pivexa

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/api-contracts/dist ./packages/api-contracts/dist
COPY --from=builder /app/packages/api-contracts/package.json ./packages/api-contracts/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/database/prisma ./database/prisma

RUN mkdir -p /app/uploads && chown -R pivexa:pivexa /app
USER pivexa

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health || exit 1

CMD ["node", "apps/api/dist/main.js"]
