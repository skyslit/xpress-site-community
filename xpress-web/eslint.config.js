import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // shadcn owns these files and regenerates them, so they are not hand-tuned
    // to our lint opinions. Exporting cva variants alongside a component is the
    // library's own convention.
    files: ['src/components/ui/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // A route manifest rather than a component module; fast refresh has nothing
    // meaningful to preserve here.
    files: ['src/app/router/routes.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
