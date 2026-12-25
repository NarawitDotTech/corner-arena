import { registerHooks } from 'node:module'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context)
    const compilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    }
    const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions,
    }).outputText
    return { shortCircuit: true, format: 'module', source }
  },
})
