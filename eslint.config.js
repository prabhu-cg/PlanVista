import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Keeps the marketing site and the application from depending on each other. */
const forbid = (files, patterns, message) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }] },
});

export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results', 'public/vendor'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  forbid(
    ['src/marketing/**'],
    ['@/dashboard/*', '@/editor/*', '@/storage/*'],
    'Marketing pages must not depend on application modules.',
  ),
  forbid(
    ['src/dashboard/**', 'src/editor/**', 'src/import/**'],
    ['@/marketing/*'],
    'Application modules must not depend on marketing pages.',
  ),
  forbid(
    ['src/shared/**', 'src/geometry/**', 'src/design-system/**'],
    ['@/marketing/*', '@/dashboard/*', '@/editor/*', '@/import/*', '@/app/*'],
    'Foundation modules must not depend on feature modules.',
  ),
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  // In tests a missing value should fail loudly, which the assertion does.
  {
    files: ['**/*.test.{ts,tsx}', 'e2e/**'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  prettier,
);
