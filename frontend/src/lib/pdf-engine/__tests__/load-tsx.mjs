/**
 * Lets a test under plain Node import the PDF documents: compiles `.tsx`, and resolves `@/` and
 * imports without an extension. `server-only` lets a server file in, as it does in Next.js. Import this file first, then `await import()` the document.
 */
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const src = new URL('../../../', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    const isAlias = specifier.startsWith('@/');
    const isOurs = context.parentURL?.startsWith(src.href);
    if (!isOurs || (!isAlias && !specifier.startsWith('.'))) return next(specifier, context);
    const base = isAlias ? new URL(specifier.slice(2), src) : new URL(specifier, context.parentURL);
    for (const end of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
      const url = new URL(base.href + end);
      if (/\.\w+$/.test(url.pathname) && existsSync(url)) return next(url.href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith('.tsx')) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: fileURLToPath(url),
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
