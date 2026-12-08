import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'artifacts/release/**', '.wrangler/**', 'playwright-report/**', 'test-results/**'] },
  ...tseslint.configs.recommended,
]
