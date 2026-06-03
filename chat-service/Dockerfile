# Stage 1: Build
FROM node:22-alpine AS build

WORKDIR /app

# Copy workspace root package files for npm workspace resolution
COPY package.json package-lock.json tsconfig.base.json ./

# Copy shared package source
COPY shared/package.json shared/
COPY shared/tsconfig.json shared/
COPY shared/src shared/src

# Copy chat-service package files
COPY chat-service/package.json chat-service/
COPY chat-service/tsconfig.json chat-service/
COPY chat-service/tsconfig.build.json chat-service/
COPY chat-service/nest-cli.json chat-service/

# Install all dependencies (including devDependencies for build)
RUN npm ci --workspace=shared --workspace=chat-service

# Build the shared package first
RUN npm run build --workspace=shared

# Copy chat-service source code
COPY chat-service/src chat-service/src

# Build the chat-service
RUN npm run build --workspace=chat-service

# Stage 2: Production
FROM node:22-alpine AS production

WORKDIR /app

# Copy workspace root package files
COPY package.json package-lock.json ./

# Copy shared package.json and built output
COPY --from=build /app/shared/package.json shared/
COPY --from=build /app/shared/dist shared/dist

# Copy chat-service package.json
COPY chat-service/package.json chat-service/

# Install only production dependencies
RUN npm ci --workspace=shared --workspace=chat-service --omit=dev

# Copy compiled chat-service output
COPY --from=build /app/chat-service/dist chat-service/dist

WORKDIR /app/chat-service

EXPOSE 5000

CMD ["node", "dist/main"]
