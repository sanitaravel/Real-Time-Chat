// AI-generated: Root Jest configuration for the real-time-chat monorepo
// Individual workspace packages extend this via their own jest.config.js

/** @type {import('jest').Config} */
const config = {
  // Use ts-jest to transform TypeScript files
  preset: 'ts-jest',

  // Default test environment
  testEnvironment: 'node',

  // Collect coverage from all TypeScript source files
  collectCoverageFrom: [
    '**/src/**/*.ts',
    '!**/src/**/*.spec.ts',
    '!**/src/**/*.test.ts',
    '!**/src/main.ts',
    '!**/src/**/*.module.ts',
    '!**/node_modules/**',
    '!**/dist/**',
  ],

  // Coverage output directory
  coverageDirectory: 'coverage',

  // Coverage reporters
  coverageReporters: ['text', 'lcov', 'html'],

  // Test file patterns
  testMatch: [
    '**/*.spec.ts',
    '**/*.test.ts',
  ],

  // Ignore patterns
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/build/',
  ],

  // Module name mapper for workspace packages
  moduleNameMapper: {
    '^@real-time-chat/shared(.*)$': '<rootDir>/shared/src$1',
    '^graphql-upload/(.*)$': '<rootDir>/test/mocks/graphql-upload.mock.js',
  },

  // ts-jest configuration
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          allowJs: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
        },
      },
    ],
  },

  // Setup files that run after the test framework is installed in the environment.
  // Configures fast-check global settings (numRuns: 100, verbose: true).
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],

  // Verbose output for property-based test results
  verbose: true,

  // Timeout for async tests (10 seconds)
  testTimeout: 10000,
};

module.exports = config;
