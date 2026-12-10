# MTPrev Digital — imagem do frontend (React + Vite servido pelo nginx).
# Estágio 1: build estático. Estágio 2: nginx serve os arquivos e encaminha /api ao serviço "api".
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ARG VITE_API_URL=/api/v1
ARG VITE_URL_PUBLICA=
ENV VITE_API_URL=$VITE_API_URL \
    VITE_URL_PUBLICA=$VITE_URL_PUBLICA
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
