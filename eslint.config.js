import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'jest.config.cjs', 'mobile/jest.config.js'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['backend/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-misused-promises': 'off',
    },
  },
  {
    files: ['sw.js'],
    languageOptions: {
      globals: globals.serviceworker,
    },
  },
  {
    files: ['registration-validation.js'],
    languageOptions: {
      globals: globals.browser,
    },
  },
);
