import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

/** Blocks both static and dynamic imports of the given src folders. */
function forbidFolders(folders, why) {
  const names = folders.join('|')
  return {
    'no-restricted-imports': [
      'error',
      { patterns: [{ regex: `(^@|^\\.{1,2}|/\\.\\.)/(${names})(/|$)`, message: why }] },
    ],
    dynamicImport: {
      selector: `ImportExpression[source.value=/^(@|\\.{1,2})\\u002F(.*\\u002F)?(${names})(\\u002F|$)/]`,
      message: why,
    },
  }
}

const clockAndChance = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Pass simulated time in. Never read the real clock here.',
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'Pass simulated time in. Never read the real clock here.',
  },
  {
    selector: "CallExpression[callee.name='Date']",
    message: 'Pass simulated time in. Never read the real clock here.',
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'Use the seeded random numbers passed in, so runs can be repeated.',
  },
]

const browserOnly = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch',
  'performance',
  'crypto',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'self',
  'globalThis',
].map((name) => ({
  name,
  message: 'This folder holds pure functions: no browser, storage, or clock.',
}))

const pure = { 'no-restricted-globals': ['error', ...browserOnly] }

const outerFolders = ['worker', 'storage', 'features', 'components', 'i18n', 'hooks']

const engine = forbidFolders(
  ['monitoring', 'templates', ...outerFolders],
  'The engine knows nothing about the rest of the app. Pass data in instead.',
)
const templates = forbidFolders(
  ['monitoring', ...outerFolders],
  'Templates are data. They may only use shared types and the engine schema.',
)
const monitoring = forbidFolders(
  ['engine', ...outerFolders],
  'Monitoring only sees readings and events, never the engine.',
)
const model = forbidFolders(
  ['engine', 'monitoring', 'templates', ...outerFolders],
  'Shared types must not depend on anything else.',
)
const pages = forbidFolders(
  ['engine', 'monitoring', 'storage'],
  'Pages show what the worker sends. They never simulate or calculate.',
)

const textMessage = 'Put UI text in the three language files and use t().'
const hardcodedText = [
  'JSXText[value=/\\p{L}/u]',
  'JSXElement > JSXExpressionContainer > Literal[value=/\\p{L}/u]',
  'JSXElement > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression) > Literal[value=/\\p{L}/u]',
  'JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=/\\p{L}/u]',
  'JSXAttribute[name.name=/^(aria-label|aria-description|aria-roledescription|aria-valuetext|title|alt|placeholder|label)$/] > Literal[value=/\\p{L}/u]',
].map((selector) => ({ selector, message: textMessage }))

export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { eqeqeq: 'error', 'no-console': ['error', { allow: ['warn', 'error'] }] },
  },
  { files: ['tools/**/*.ts'], rules: { 'no-console': 'off' } },
  {
    files: ['src/**/*.tsx'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/**/*.test.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...hardcodedText] },
  },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      ...pure,
      'no-restricted-imports': engine['no-restricted-imports'],
      'no-restricted-syntax': ['error', engine.dynamicImport, ...clockAndChance],
    },
  },
  {
    files: ['src/templates/**/*.ts'],
    rules: {
      ...pure,
      'no-restricted-imports': templates['no-restricted-imports'],
      'no-restricted-syntax': ['error', templates.dynamicImport, ...clockAndChance],
    },
  },
  {
    files: ['src/monitoring/**/*.ts'],
    rules: {
      ...pure,
      'no-restricted-imports': monitoring['no-restricted-imports'],
      'no-restricted-syntax': ['error', monitoring.dynamicImport, ...clockAndChance],
    },
  },
  {
    files: ['src/model/**/*.ts'],
    rules: {
      ...pure,
      'no-restricted-imports': model['no-restricted-imports'],
      'no-restricted-syntax': ['error', model.dynamicImport, ...clockAndChance],
    },
  },
  {
    files: ['src/{features,components}/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': pages['no-restricted-imports'],
      'no-restricted-syntax': ['error', ...hardcodedText, pages.dynamicImport],
    },
  },
)
