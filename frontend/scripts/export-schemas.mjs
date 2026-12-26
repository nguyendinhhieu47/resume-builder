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

// Writing rules: the frontend module is the source; the Go package embeds this export.
const wr = require('../src/lib/writing-rules/index.ts');
const beWritingRulesDir = resolve(__dirname, '../../backend/internal/shared/writingrules');
mkdirSync(resolve(beWritingRulesDir, 'testdata'), { recursive: true });
const writingRules = {
  version: 1,
  thresholds: wr.WRITING_THRESHOLDS,
  severity: wr.SEVERITY_BY_CODE,
  fieldCodes: wr.FIELD_CODES,
  lexicon: wr.WRITING_LEXICON,
  rules: wr.WRITING_RULES,
  examples: wr.WRITING_EXAMPLES,
  prompts: Object.fromEntries(
    ['en', 'vi'].map((lang) => [
      lang,
      { brief: wr.buildWritingRulesPrompt(lang, 'brief'), full: wr.buildWritingRulesPrompt(lang, 'full') },
    ])
  ),
};
writeFileSync(resolve(beWritingRulesDir, 'writing-rules.json'), JSON.stringify(writingRules, null, 2) + '\n', 'utf8');
writeFileSync(
  resolve(beWritingRulesDir, 'testdata/lint-cases.json'),
  readFileSync(resolve(__dirname, '../src/lib/writing-rules/__tests__/fixtures/lint-cases.json')),
);
console.log('Exported writing-rules.json and lint fixtures');

// The templates an AI may choose from, in the order of the gallery.
const { RESUME_TEMPLATES } = require('../src/features/cv-workbench/lib/templates.ts');
const beTemplatesDir = resolve(__dirname, '../../backend/internal/shared/templates');
mkdirSync(beTemplatesDir, { recursive: true });
const rows = RESUME_TEMPLATES.map(({ id, name, category, columns, atsSafe }) =>
  JSON.stringify({ id, name, category, columns, atsSafe }),
);
writeFileSync(resolve(beTemplatesDir, 'templates.json'), `[\n  ${rows.join(',\n  ')}\n]\n`, 'utf8');
console.log('Exported templates.json');
