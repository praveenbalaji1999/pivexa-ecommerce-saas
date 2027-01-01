# PIVEXA TECHNOLOGIES — Angular Portal Multi-Stage Production Dockerfile
# Build with:
#   docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=master-admin -t pivexa-master-admin .
#   docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=tenant-admin -t pivexa-tenant-admin .
#   docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=storefront -t pivexa-storefront .

FROM node:24-alpine AS builder
ARG APP_NAME=storefront

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/ packages/
COPY apps/web/${APP_NAME}/package.json apps/web/${APP_NAME}/

RUN npm ci --workspace=@pivexa/api-contracts --workspace=@pivexa/${APP_NAME} --include-workspace-root

COPY apps/web/${APP_NAME}/ apps/web/${APP_NAME}/
RUN npm run build --workspace=@pivexa/api-contracts \
  && npm run build --workspace=@pivexa/${APP_NAME}

FROM nginx:1.27-alpine AS runtime
ARG APP_NAME=storefront

COPY infra/nginx/spa.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/${APP_NAME}/dist/${APP_NAME}/browser /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
