# Stage 1: Build
FROM node:24-alpine AS build

WORKDIR /app

# Copy workspace root package files for npm workspace resolution
COPY package.json package-lock.json tsconfig.base.json ./

# Copy shared package source
COPY shared/package.json shared/
COPY shared/tsconfig.json shared/
COPY shared/src shared/src

# Copy user-service package files
COPY user-service/package.json user-service/
COPY user-service/tsconfig.json user-service/
COPY user-service/tsconfig.build.json user-service/
COPY user-service/nest-cli.json user-service/

# Install all dependencies (including devDependencies for build)
RUN npm ci --workspace=shared --workspace=user-service

# Build the shared package first
RUN npm run build --workspace=shared

# Copy user-service source code
COPY user-service/src user-service/src

# Build the user-service
RUN npm run build --workspace=user-service

# Stage 2: Production
FROM node:24-alpine AS production

WORKDIR /app

# Copy workspace root package files
COPY package.json package-lock.json ./

# Copy shared package.json and built output
COPY --from=build /app/shared/package.json shared/
COPY --from=build /app/shared/dist shared/dist

# Copy user-service package.json
COPY user-service/package.json user-service/

# Install only production dependencies
RUN npm ci --workspace=shared --workspace=user-service --omit=dev

# Copy compiled user-service output
COPY --from=build /app/user-service/dist user-service/dist

WORKDIR /app/user-service

EXPOSE 4000

CMD ["node", "dist/main"]
