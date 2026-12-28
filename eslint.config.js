import globals from 'globals';

export default [
  { ignores: ['static/**', 'dist/**', 'artifacts/**', 'docs/**'] },
  {
    files: ['src/**/*.js', 'tests/galaxy-gpu.cjs', 'tests/browser.cjs', 'tests/benchmark.cjs'],
    languageOptions: { globals: globals.browser },
  },
  { files: ['**/*.cjs', '*.js'], languageOptions: { globals: globals.node } },
  {
    rules: {
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-duplicate-case': 'error',
      'no-func-assign': 'error',
      'no-const-assign': 'error',
      'no-import-assign': 'error',
      'no-fallthrough': 'error',
      'no-unsafe-optional-chaining': 'error',
      'no-self-assign': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
    },
  },
];
