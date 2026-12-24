/** Writes src/styles/tokens.generated.css from the seeds and roles in design-tokens/palette.mjs. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { buildTokens, renderCss } from './design-tokens/palette.mjs';

const target = fileURLToPath(new URL('../src/styles/tokens.generated.css', import.meta.url));
writeFileSync(target, renderCss(buildTokens()));
console.log(`Wrote ${target}`);
