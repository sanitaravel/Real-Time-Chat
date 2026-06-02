// AI-generated: Root Jest E2E configuration that runs all e2e tests across services in a single process
/** @type {import('jest').Config} */
const config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  testRegex: '.e2e-spec.ts$',
  roots: ['<rootDir>/user-service/test', '<rootDir>/chat-service/test'],
  transform: {
    '^.+\\.(t|j)s$': [
      'ts-jest',
      {
        tsconfig: {
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          target: 'ES2022',
          module: 'CommonJS',
          moduleResolution: 'node',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          strict: true,
          skipLibCheck: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    '^@real-time-chat/shared(.*)$': '<rootDir>/shared/src$1',
    '^graphql-upload/(.*)$': '<rootDir>/test/mocks/graphql-upload.mock.js',
  },
  // E2E tests with testcontainers need longer timeouts
  testTimeout: 90000,
  verbose: true,
};

module.exports = config;
