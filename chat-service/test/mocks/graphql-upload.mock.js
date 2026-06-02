// AI-generated: Jest mock for graphql-upload ESM modules.
// graphql-upload v16+ is pure ESM and cannot be require()'d directly by Jest
// running in CommonJS mode. This mock provides a minimal GraphQLScalarType
// stub so unit tests that transitively import graphql-upload do not crash.
// File upload behaviour is not exercised in unit tests.

const { GraphQLScalarType } = require('graphql');

const GraphQLUpload = new GraphQLScalarType({
  name: 'Upload',
  description:
    'The `Upload` scalar type represents a file upload (mock for Jest).',
  parseValue: (value) => value,
  parseLiteral: () => null,
  serialize: (value) => value,
});

module.exports = { default: GraphQLUpload, GraphQLUpload };
