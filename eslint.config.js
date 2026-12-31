// Catches real mistakes, not style: missing imports, leftovers, and browser code creeping into the rules.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['p2p.js', 'rapier.js', 'node_modules/'] },
  js.configs.recommended,
  { rules: { 'no-empty': ['error', { allowEmptyCatch: true }], 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }], 'prefer-const': ['error', { destructuring: 'all' }] } },
  // The sim gets no browser globals at all, so using document or window there is an error
  { files: ['sim.js', 'sim/**'], rules: { 'no-restricted-imports': ['error', { patterns: ['three', '**/view/**', '**/net.js', '**/game.js'] }] } },
  { files: ['game.js', 'net.js', 'view/**'], languageOptions: { globals: globals.browser } },
  { files: ['tests/**', 'tools/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
];
