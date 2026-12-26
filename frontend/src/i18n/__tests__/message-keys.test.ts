import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const MESSAGES = join(ROOT, 'src/i18n/messages/vi'); // i18n-parity.test.ts holds the others to the same keys.

/** Keys put together from plain strings, which their type does not name. Say which code reads them. */
const BY_HAND = [
  /^credits\.errors\./, // ai-credits/lib/ai-errors.ts, by the server's code; its test holds each code to a text
  // lib/auth/account-errors.ts, by the server's code; its test holds each code to a text
  /^workspace\.auth\.(code(Invalid|InvalidLeft|Expired|AttemptsExceeded)|currentPasswordWrong|registrationRequired|checkInput)$/,
  /^workspace\.auth\.email(Limit|DailyLimit|DailyLimitHours|NotConfigured|SendFailed|NotVerified|Unchanged)$/,
  /^workspace\.auth\.(username(Invalid|Length|Format|Reserved|Taken|ChangeLimit)|accountErrorGeneral|accountNotDeleted)$/,
  /^common\.photoTemplates\./, // cv-workbench/lib/template-display.ts, by template and feature
  /^workbench\.guide\./, // the mascot of the builder
  /^workbench\.ai\.(tools|sections|fields|values)\./, // components/ai: names the backend and the CV use
  /^workbench\.sections\.add(Role|Degree|Group|Project|Language|Certification|Award|Volunteer|Interest|Reference)$/, // section-meta.tsx
  /^workspace\.coverLetter\.(sender|recipient)[A-Z]\w+$/, // letter-form.tsx
  /^workspace\.coverLetter\.template(Greeting|SignOff)$/, // dashboard/lib/new-letter.ts
  /^workspace\.dashboard\.importCount(Exp|Edu|Skills|Projects|Languages|Certs|Awards)$/, // import-draft.ts
  /^workspace\.dashboard\.importError(TooLarge|Unsupported|InvalidJson|PdfEmpty|Docx|Empty|Unreadable)$/, // import-draft.ts
  /^workspace\.dashboard\.import(LowStructureHint|MissingContact|LanguageLevels|Table)$/, // import-review-step.tsx
  /^workspace\.dashboard\.sharePassword(Empty|Spaces|TooLong)$/, // share-dialog.tsx
];

function leaves(node: object, path: string): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${path}.${key}`] : leaves(value as object, `${path}.${key}`),
  );
}

/** Every `t(…)` in src/, with the keys its argument can be by type; `null` when that is any string. */
function readKeys() {
  const { config } = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile);
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, ROOT);
  const files = readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/(^|[\\/])__tests__[\\/]/.test(file))
    .map((file) => join(ROOT, 'src', file));
  const program = ts.createProgram(files, { ...options, incremental: false });
  const checker = program.getTypeChecker();

  const stringsOf = (node: ts.Expression): string[] | null => {
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return stringsOf(node.expression);
    if (ts.isConditionalExpression(node)) {
      const [yes, no] = [stringsOf(node.whenTrue), stringsOf(node.whenFalse)];
      return yes && no && [...yes, ...no];
    }
    if (ts.isTemplateExpression(node)) {
      return node.templateSpans.reduce<string[] | null>((starts, { expression, literal }) => {
        const middles = stringsOf(expression);
        return starts && middles && starts.flatMap((start) => middles.map((middle) => start + middle + literal.text));
      }, [node.head.text]);
    }
    const type = checker.getTypeAtLocation(node);
    const whole = checker.getBaseConstraintOfType(type) ?? type;
    const parts = (whole.isUnion() ? whole.types : [whole]).filter(
      ({ flags }) => !(flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)),
    );
    return parts.every((part) => part.isStringLiteral() || part.isNumberLiteral())
      ? parts.map((part) => String((part as ts.LiteralType).value))
      : null;
  };

  const isTranslator = (node: ts.Node) => {
    const type = checker.getTypeAtLocation(node);
    return type.getCallSignatures().length > 0 && ['rich', 'has', 'raw'].every((name) => type.getProperty(name));
  };

  /** The namespace of a translator made in the same file; `null` for one that was handed over. */
  const namespaceOf = (node: ts.Expression): string[] | null => {
    const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
    let made = declaration && ts.isVariableDeclaration(declaration) ? declaration.initializer : undefined;
    if (made && ts.isAwaitExpression(made)) made = made.expression;
    if (!made || !ts.isCallExpression(made) || !/^(use|get)Translations$/.test(made.expression.getText())) return null;
    const [argument] = made.arguments;
    return argument ? stringsOf(argument) : [''];
  };

  const calls: { at: string; namespaces: string[] | null; keys: string[] | null }[] = [];
  for (const file of program.getSourceFiles()) {
    if (file.isDeclarationFile || file.fileName.includes('/node_modules/')) continue;
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.arguments.length > 0) {
        let callee = node.expression;
        if (ts.isPropertyAccessExpression(callee) && /^(rich|markup|raw|has)$/.test(callee.name.text)) {
          callee = callee.expression;
        }
        if ((ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee)) && isTranslator(callee)) {
          const line = file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          calls.push({
            at: `${relative(ROOT, file.fileName).replace(/\\/g, '/')}:${line}`,
            namespaces: namespaceOf(callee),
            keys: stringsOf(node.arguments[0]),
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return calls;
}

test('every message is read by some code, and every key that is read exists', () => {
  const known = new Set(
    readdirSync(MESSAGES).flatMap((file) =>
      leaves(JSON.parse(readFileSync(join(MESSAGES, file), 'utf8')), file.replace('.json', '')),
    ),
  );
  const calls = readKeys();
  assert.ok(calls.length > 1000, `only ${calls.length} calls found: the check does not see the code any more`);
  const namespaces = [...new Set(['', ...calls.flatMap((call) => call.namespaces ?? [])])];

  const read = new Set<string>();
  const missing: string[] = [];
  for (const { at, namespaces: own, keys } of calls) {
    for (const key of keys ?? []) {
      // A translator that was handed over can be of any namespace.
      const found = (own ?? namespaces).map((name) => (name ? `${name}.${key}` : key)).filter((path) => known.has(path));
      found.forEach((path) => read.add(path));
      if (found.length === 0) missing.push(`${key} (${at})`);
    }
  }
  assert.deepEqual(missing, [], 'keys that no message has');
  const unread = [...known].filter((key) => !read.has(key) && !BY_HAND.some((pattern) => pattern.test(key)));
  assert.deepEqual(unread, [], 'delete these in all six locales, or add them to BY_HAND with the code that reads them');
});
