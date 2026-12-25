# Third-party notices

EzCV itself is under the [GNU Affero General Public License v3.0](LICENSE) only. It contains work of others under their own licenses. Packages installed with npm or Go modules carry their licenses with them and are not listed here.

| What | Where | License |
|---|---|---|
| Reactive Resume: 18 template designs were ported from it, and the CV data model and the import review were inspired by it | `frontend/src/features/cv-workbench/lib/templates.ts`, `frontend/src/lib/pdf-engine/`, `frontend/src/lib/cv-import/review-import.ts` | MIT, see below |
| Forme PDF engine (`@formepdf/core`) | `frontend/public/forme_bg.wasm` | MIT |
| PDF.js worker (`pdfjs-dist`), Mozilla Foundation | `frontend/public/pdf.worker.min.mjs` | Apache License 2.0, named in the file |
| JetBrains Mono, The JetBrains Mono Project Authors | `frontend/public/fonts/JetBrainsMono-*.ttf` | SIL Open Font License 1.1, named in the files |
| Liberation Sans and Serif, Google Corporation and Red Hat, Inc. | `frontend/public/fonts/Liberation*.ttf` | SIL Open Font License 1.1, named in the files |
| Skills for coding agents, with their fonts | `.agents/skills/` | See the license files there |

## Reactive Resume

MIT License

Copyright (c) 2026 Amruth Pillai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
