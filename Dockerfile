# Image frontend (SSR).  docker build -t dashboard-frontend .
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
# Asal aksi tepercaya (host, dipisah koma) untuk CSRF di belakang TLS; lihat react-router.config.ts.
ARG ALLOWED_ACTION_ORIGINS=""
ENV ALLOWED_ACTION_ORIGINS=${ALLOWED_ACTION_ORIGINS}
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /src/build ./build
USER node
EXPOSE 3000
CMD ["node_modules/.bin/react-router-serve", "./build/server/index.js"]
