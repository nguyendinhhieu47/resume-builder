/**
 * For tests: a builder left open in a tab, as the hooks wire it. Call `resolveSourceImports()`
 * before importing it.
 */

import type { CvDetail } from '@/contracts/cv.contract';

const { loadBuilderDocument } = await import('../load-document.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { createSaveSession } = await import('../save-session.ts');
const { createWriteLog } = await import('../document-sync.ts');
const { createCvSaver } = await import('../cv-saver.ts');
const { writeDraft } = await import('../draft-store.ts');
const { addVersionSnapshot } = await import('../version-store.ts');
const { saveTargetJd } = await import('../target-jd-store.ts');
const { saveChat } = await import('../chat-history-store.ts');

export type OpenEditor = Awaited<ReturnType<typeof openEditor>>;

/** Without `documentId` the CV is not a document yet. */
export async function openEditor(documentId?: string) {
  const owner = createWorkOwner();
  const loaded = await loadBuilderDocument({ docId: documentId, owner });
  const empty = { id: 'mau', title: 'CV', templateId: 't', content: { personalInfo: { fullName: '' } } } as unknown as CvDetail;
  const cv = loaded.cv ?? empty;
  const session = createSaveSession({ cv, dirty: loaded.unsaved, atsScore: 0, atsScoredCv: cv, documentId, owner });
  Object.assign(session, { hydrated: true, serverUpdatedAt: loaded.baseUpdatedAt, loadFailed: loaded.missing });
  const writeLog = createWriteLog();
  const writeMirror = (next: CvDetail) => writeDraft(session, writeLog, next);
  const saver = createCvSaver({
    session,
    writeLog,
    writeMirror,
    scheduleMirror: (next) => void writeMirror(next),
    noteServerVersion: (updatedAt) => (session.serverUpdatedAt = updatedAt),
    followDocumentMove: () => {},
    adoptDocumentId: (documentId, serverUpdatedAt) => void Object.assign(session, { documentId, serverUpdatedAt }),
    markLoaded: () => {},
    hydrate: () => {},
    markUnsaved: () => {},
    askAboutVersion: () => {},
  });
  /** What the builder keeps under its author without being asked, a text of `name` in each. */
  const keepHere = (name: string): boolean[] => {
    session.cv = { ...session.cv, content: { ...session.cv.content, personalInfo: { fullName: name } } } as CvDetail;
    session.dirty = true;
    const key = session.documentId ?? 'unsaved';
    const version = { id: `v ${name}`, label: '', templateId: 't', createdAt: '2026-12-25T00:00:00.000Z', content: session.cv.content };
    saveChat(key, [{ id: `m ${name}`, content: name } as never], owner.scope());
    return [
      writeMirror(session.cv),
      addVersionSnapshot(key, version as never, owner.scope()),
      saveTargetJd(key, name, owner.scope()),
    ];
  };
  const send = () => saver.send(session.cv, { keepalive: false });
  return { owner, session, screen: () => session.cv.content.personalInfo.fullName, keepHere, send, ensurePersisted: saver.ensurePersisted };
}
