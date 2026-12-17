import globals from 'globals';

const rules={
  'no-undef':'error',
  'no-unused-vars':['error',{args:'none',caughtErrors:'none'}],
  'no-import-assign':'error',
  'no-redeclare':'error',
  'no-dupe-keys':'error',
  'no-unreachable':'error',
  'no-self-assign':'error',
  'no-constant-condition':['error',{checkLoops:false}],
};
export default [
  {ignores:['vendor/','node_modules/']},
  {files:['js/**/*.js','sync.js','firebase-config.js'],languageOptions:{ecmaVersion:2024,sourceType:'module',
    globals:{...globals.browser,Tesseract:'readonly',pdfjsLib:'readonly',RSSync:'readonly'}},rules},
  {files:['js/theme.js'],languageOptions:{sourceType:'script'}},
  {files:['sw.js'],languageOptions:{ecmaVersion:2024,sourceType:'script',globals:globals.serviceworker},rules},
  {files:['tools/**/*.cjs'],languageOptions:{ecmaVersion:2024,sourceType:'commonjs',globals:{...globals.node,...globals.browser,Tesseract:'readonly'}},rules},
  {files:['tools/**/*.mjs'],languageOptions:{ecmaVersion:2024,sourceType:'module',globals:globals.node},rules},
  {files:['tests/**/*.js','eslint.config.js'],languageOptions:{ecmaVersion:2024,sourceType:'module',globals:globals.node},rules},
];
