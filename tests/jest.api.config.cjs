module.exports = {
  displayName: 'api',
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/helpers/environment.js'],
  testMatch: ['<rootDir>/api/**/*.test.js'],
  transform: {},
  setupFilesAfterEnv: ['<rootDir>/helpers/legacyOperations.jest.js', '<rootDir>/helpers/adminLocation.js'],
  testTimeout: 15000,
  coverageDirectory: '<rootDir>/../coverage/api',
};
