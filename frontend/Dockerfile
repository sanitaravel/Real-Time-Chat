# Stage 1: Build
FROM node:22-alpine AS build

WORKDIR /app

# Vite resolves import.meta.env.* at build time, so these must be set as ENV
ARG VITE_USER_SERVICE_URL=/api/user/graphql
ARG VITE_CHAT_SERVICE_URL=/api/chat/graphql
ARG VITE_CHAT_SERVICE_WS_URL=ws://localhost:3000/api/chat/graphql
ENV VITE_USER_SERVICE_URL=$VITE_USER_SERVICE_URL
ENV VITE_CHAT_SERVICE_URL=$VITE_CHAT_SERVICE_URL
ENV VITE_CHAT_SERVICE_WS_URL=$VITE_CHAT_SERVICE_WS_URL

# Copy workspace root package files for npm workspace resolution
COPY package.json package-lock.json ./

# Copy frontend package files
COPY frontend/package.json frontend/

# Install all dependencies (including devDependencies for build)
RUN npm ci --workspace=frontend

# Copy frontend source code and config
COPY frontend/tsconfig.json frontend/
COPY frontend/tsconfig.app.json frontend/
COPY frontend/tsconfig.node.json frontend/
COPY frontend/vite.config.ts frontend/
COPY frontend/index.html frontend/
COPY frontend/src frontend/src
COPY frontend/public frontend/public

# Build the frontend
RUN npm run build --workspace=frontend

# Stage 2: Production (nginx to serve static files)
FROM nginx:1.27-alpine AS production

# Copy built static assets from build stage
COPY --from=build /app/frontend/dist /usr/share/nginx/html

# Copy custom nginx configuration for SPA routing
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
