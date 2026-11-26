import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { z } from 'zod';

const require = createRequire(import.meta.url);
require.extensions['.ts'] = function (mod, filename) {
  const source = readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  mod._compile(outputText, filename);
};

const { CvContentSchema } = require('../src/contracts/cv.contract.ts');
const { CoverLetterContentSchema } = require('../src/contracts/cover-letter.contract.ts');

const __dirname = dirname(fileURLToPath(import.meta.url));
const feContractsDir = resolve(__dirname, '../src/contracts');
const beSchemasDir = resolve(__dirname, '../../backend/internal/modules/document/domain/schemas');

mkdirSync(feContractsDir, { recursive: true });
mkdirSync(beSchemasDir, { recursive: true });

const resumeSchema = z.toJSONSchema(CvContentSchema, { io: 'input', unrepresentable: 'any' });
const coverLetterSchema = z.toJSONSchema(CoverLetterContentSchema, { io: 'input', unrepresentable: 'any' });

const outputs = [
  ['resume-content.schema.json', JSON.stringify(resumeSchema, null, 2) + '\n'],
  ['cover-letter-content.schema.json', JSON.stringify(coverLetterSchema, null, 2) + '\n'],
];

for (const [filename, content] of outputs) {
  writeFileSync(resolve(feContractsDir, filename), content, 'utf8');
  writeFileSync(resolve(beSchemasDir, filename), content, 'utf8');
  console.log(`Exported ${filename}`);
}
