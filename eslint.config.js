// Catches real mistakes: missing imports, leftovers, and browser code creeping into the rules. Two rules are
// about reading it: one variable per line, and braces on every if. Prettier does the rest of the spacing.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['p2p.js', 'rapier.js', 'node_modules/'] },
  js.configs.recommended,
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'prefer-const': ['error', { destructuring: 'all' }],
      'one-var': ['error', 'never'],
      curly: 'error',
    },
  },
  // The sim gets no browser globals at all, so using document or window there is an error
  {
    files: ['sim.js', 'sim/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['three', '**/view/**', '**/net.js', '**/net/**', '**/game.js'] },
      ],
    },
  },
  { files: ['game.js', 'net.js', 'net/**', 'view/**'], languageOptions: { globals: globals.browser } },
  { files: ['tests/**', 'tools/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
  // These hand functions to the page to run there. __game is what game.js leaves out for them
  {
    files: ['tests/page.js', 'tests/page/**', 'tests/stress.test.js', 'tools/pictures.js'],
    languageOptions: { globals: { ...globals.browser, __game: 'readonly' } },
  },
];
