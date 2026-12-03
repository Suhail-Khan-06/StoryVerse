// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*', 'coverage/*', 'playwright-report/*', 'test-results/*'],
  },
  {
    files: ['jest.setup.ts', '**/__tests__/**', 'src/test/**'],
    languageOptions: { globals: { jest: 'readonly', describe: 'readonly', it: 'readonly', expect: 'readonly', beforeEach: 'readonly', afterAll: 'readonly' } },
    // jest.mock factories must use require(): they are hoisted above imports.
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]);
