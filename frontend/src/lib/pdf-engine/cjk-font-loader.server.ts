import 'server-only';

import { createCjkFontLoader } from './cjk-font-source';

export { resolveCjkPackAlias, type CanonicalCjkPack } from './cjk-font-source';

/** The font's file, kept in the memory of this server. */
export const loadCjkFontBuffer = createCjkFontLoader();
