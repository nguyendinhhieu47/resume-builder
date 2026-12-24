/**
 * @file use-cv-builder.ts
 * @description Centralized React state management hook for EzCV Multi-Industry Resume Builder.
 * Composes pure history reducer (`cv-history-reducer.ts`), generic collection mutators,
 * and multi-industry preset / section-order / legacy-link normalization (`@/lib/resume-presets`).
 */

'use client';

import { useState, useReducer, useMemo, useDeferredValue, useCallback, useEffect, useRef } from 'react';
import { ApiError } from '@/lib/api-client';
import type { AiFocusContext } from '@/contracts/ai.contract';
import type {
  CvDetail,
  DesignConfig,
  CvVersionSnapshot,
  ExperienceEntry,
  EducationEntry,
  ProjectEntry,
  Skill,
  LanguageEntry,
  CertificationEntry,
  ProfileEntry,
  AwardEntry,
  InterestEntry,
  VolunteerEntry,
  ReferenceEntry,
  IndustryPresetId,
  ResumeSectionOrderKey,
} from '@/contracts/cv.contract';
import {
  getIndustryPreset,
  normalizeLegacyPersonalLinks,
} from '@/lib/resume-presets';
import { ensureSession, resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import { useAgentEvents } from '@/lib/agent-events';
import {
  createWorkspaceDocument,
  fetchServerDocument,
  moveDocumentScopedData,
  registerWorkspaceCleanupHook,
  saveWorkspaceDocument,
  serverUpdatedAtOf,
  toCvDetail,
  upsertLocalDocument,
  WORKSPACE_KEYS,
  writeScopedJson,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { SAMPLE_CV_DATA } from '../lib/sample-data';
import { buildUnloadPatch } from '../lib/unload-patch';
import { selectUnloadMirror } from '../lib/unload-mirror';
import type { DraftRecord } from '../lib/draft-recovery';
import {
  createWriteLog,
  documentFingerprint,
  isNewerTimestamp,
  rememberServerVersion,
} from '../lib/document-sync';
import {
  deriveSaveStatus,
  resolveSaveOutcome,
  type SaveErrorKind,
  type SaveOutcome,
  type SaveStatus,
} from '../lib/save-outcome';
import { loadBuilderDocument, type LoadedDocument } from '../lib/load-document';
import { createSaveQueue, type SaveQueue } from '../lib/save-queue';
import type { EditorSelection, ListSectionId } from '../lib/editor-selection';
import type { HighlightSectionId } from '../lib/inline-field-binding';
import type { BuilderViewMode, WorkbenchUrlParams } from '../lib/workbench-url-state';
import { useCvVersions } from './use-cv-versions';
import { useTargetJd } from './use-target-jd';
import { useWorkbenchUrlSync } from './use-workbench-url-sync';
import { evaluateAtsCompliance, type AtsEvaluationResult } from '../lib/ats-evaluator';
import {
  moveSectionItemInCv,
  moveSectionOrderInCv,
  reorderEntryHighlightsInCv,
  reorderSectionItemInCv,
  reorderSectionItemRelativeToId,
  reorderSectionOrderInCv,
} from '../lib/cv-reorder';
import {
  BLANK_CV,
  createInitialHistoryState,
  cvHistoryReducer,
} from '../lib/cv-history-reducer';
import {
  appendSectionItem,
  patchSectionItemById,
  prependSectionItem,
  removeSectionItemById,
  setPersonalInfoField,
  toggleSectionItemHiddenById,
} from '../lib/cv-collection-mutators';

export type BuilderSectionTab =
  | 'basics'
  | 'summary'
  | 'profiles'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'languages'
  | 'awards'
  | 'certifications'
  | 'interests'
  | 'volunteer'
  | 'references'
  | 'jd-matcher';

export type { BuilderViewMode, WorkbenchUrlParams } from '../lib/workbench-url-state';

export interface PendingAiPrompt {
  id: string;
  text: string;
  autoSend: boolean;
}

export interface RemoteAgentNotice {
  clientName: string;
  toolName: string;
  versionId?: string;
}

export interface PendingRemoteUpdate extends RemoteAgentNotice {
  cv: CvDetail;
  serverUpdatedAt?: string;
}

export interface UseCvBuilderReturn {
  documentId?: string;
  ensurePersistedDocument: () => Promise<string>;
  remoteNotice: RemoteAgentNotice | null;
  clearRemoteNotice: () => void;
  pendingRemoteUpdate: PendingRemoteUpdate | null;
  acceptRemoteUpdate: () => void;
  dismissRemoteUpdate: () => void;
  cv: CvDetail;
  activeTab: BuilderSectionTab;
  setActiveTab: (tab: BuilderSectionTab) => void;
  /** What is currently open in the editor panel; null shows the section overview. */
  selection: EditorSelection | null;
  setSelection: (selection: EditorSelection | null, opts?: { replace?: boolean }) => void;
  viewMode: BuilderViewMode;
  setViewMode: (mode: BuilderViewMode) => void;
  hoveredTemplateId: string | null;
  setHoveredTemplateId: (id: string | null) => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  targetJd: string;
  setTargetJd: (jd: string) => void;
  atsResult: AtsEvaluationResult;
  /** `local`: only this browser has the last edits; `error`: nobody has them for sure. */
  saveStatus: SaveStatus;
  /** Set only when `saveStatus` is `error`; `session` means the user has to sign in again. */
  saveErrorKind: SaveErrorKind | null;
  retrySave: () => void;
  renderedPageCount: number;
  setRenderedPageCount: (count: number) => void;
  aiFocusContext: AiFocusContext | null;
  setAiFocusContext: (focus: AiFocusContext | null) => void;
  pendingAiPrompt: PendingAiPrompt | null;
  clearPendingAiPrompt: () => void;
  askAiWithContext: (
    focus: AiFocusContext | null,
    prompt?: string,
    opts?: { autoSend?: boolean }
  ) => void;
  applyAiCvUpdater: (updater: (prev: CvDetail) => CvDetail) => void;

  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  /** Saved versions of this CV, newest first. */
  versions: CvVersionSnapshot[];
  /** Versions from before they were kept per CV; which CV they belong to is unknown. */
  legacyVersions: CvVersionSnapshot[];
  /** Returns false when the browser could not store the version. */
  createVersionSnapshot: (label?: string) => boolean;
  restoreVersionSnapshot: (id: string) => void;

  updateDesignConfig: (updates: Partial<DesignConfig>) => void;
  resetDesignConfig: () => void;
  setIndustryPreset: (industry: IndustryPresetId) => void;
  moveSectionOrder: (
    key: ResumeSectionOrderKey,
    direction: 'up' | 'down',
    visibleKeys?: readonly ResumeSectionOrderKey[]
  ) => void;
  reorderSectionOrder: (
    key: ResumeSectionOrderKey,
    toVisibleIndex: number,
    visibleKeys?: readonly ResumeSectionOrderKey[]
  ) => void;
  moveSectionItem: (
    sectionId: ListSectionId,
    itemId: string,
    direction: 'up' | 'down',
    opts?: { visibleOnly?: boolean }
  ) => void;
  reorderSectionItem: (sectionId: ListSectionId, fromItemId: string, toIndex: number) => void;
  reorderSectionItemRelative: (
    sectionId: ListSectionId,
    fromItemId: string,
    targetItemId: string,
    placement: 'before' | 'after'
  ) => void;
  reorderEntryHighlights: (
    sectionId: HighlightSectionId,
    itemId: string,
    fromIndex: number,
    toIndex: number
  ) => void;
  updateCustomSectionTitle: (key: ResumeSectionOrderKey, title: string) => void;
  applyInlinePatch: (coalesceKey: string, updater: (prev: CvDetail) => CvDetail) => void;
  insertEntryHighlight: (
    sectionId: HighlightSectionId,
    itemId: string,
    afterIndex?: number
  ) => number;
  removeEntryHighlight: (
    sectionId: HighlightSectionId,
    itemId: string,
    index: number
  ) => void;
  importCvData: (nextCv: CvDetail) => void;

  updatePersonalInfo: (field: string, value: string) => void;
  updateSummary: (summary: string) => void;

  addProfile: (network?: string) => void;
  updateProfile: (id: string, updates: Partial<ProfileEntry>) => void;
  removeProfile: (id: string) => void;
  toggleProfileVisibility: (id: string) => void;

  addExperience: () => void;
  updateExperience: (id: string, updates: Partial<ExperienceEntry>) => void;
  removeExperience: (id: string) => void;
  toggleExperienceVisibility: (id: string) => void;

  addEducation: () => void;
  updateEducation: (id: string, updates: Partial<EducationEntry>) => void;
  removeEducation: (id: string) => void;
  toggleEducationVisibility: (id: string) => void;

  addProject: () => void;
  updateProject: (id: string, updates: Partial<ProjectEntry>) => void;
  removeProject: (id: string) => void;
  toggleProjectVisibility: (id: string) => void;

  addSkill: () => void;
  updateSkill: (nameOrId: string, updates: Partial<Skill>) => void;
  removeSkill: (nameOrId: string) => void;
  toggleSkillVisibility: (nameOrId: string) => void;
  addSkillKeyword: (nameOrId: string, keyword: string) => void;
  removeSkillKeyword: (nameOrId: string, keyword: string) => void;

  addLanguage: () => void;
  updateLanguage: (id: string, updates: Partial<LanguageEntry>) => void;
  removeLanguage: (id: string) => void;
  toggleLanguageVisibility: (id: string) => void;

  addCertification: () => void;
  updateCertification: (id: string, updates: Partial<CertificationEntry>) => void;
  removeCertification: (id: string) => void;
  toggleCertificationVisibility: (id: string) => void;

  addAward: () => void;
  updateAward: (id: string, updates: Partial<AwardEntry>) => void;
  removeAward: (id: string) => void;
  toggleAwardVisibility: (id: string) => void;

  addInterest: () => void;
  updateInterest: (id: string, updates: Partial<InterestEntry>) => void;
  removeInterest: (id: string) => void;
  toggleInterestVisibility: (id: string) => void;
  addInterestKeyword: (id: string, keyword: string) => void;
  removeInterestKeyword: (id: string, keyword: string) => void;

  addVolunteer: () => void;
  updateVolunteer: (id: string, updates: Partial<VolunteerEntry>) => void;
  removeVolunteer: (id: string) => void;
  toggleVolunteerVisibility: (id: string) => void;

  addReference: () => void;
  updateReference: (id: string, updates: Partial<ReferenceEntry>) => void;
  removeReference: (id: string) => void;
  toggleReferenceVisibility: (id: string) => void;

  setTemplate: (templateId: string) => void;
  loadSampleCv: () => void;
  resetToBlankCv: () => void;
}

const LOCAL_MIRROR_DEBOUNCE_MS = 1500;
/** Where versions and the job description of a CV without an id are kept until it gets one. */
const UNSAVED_DOCUMENT_KEY = 'unsaved';

const LOAD_FAILED_OUTCOME: SaveOutcome = {
  status: 'error',
  errorKind: 'other',
  autoRetry: false,
  conflict: false,
};

const DEFAULT_DESIGN_BASE: DesignConfig = {
  paperSize: 'a4',
  fontSize: 10.5,
  lineHeight: 0.62,
  marginMm: 16,
};

export function useCvBuilder(
  initialCv?: CvDetail,
  documentId?: string,
  initialUrlParams?: WorkbenchUrlParams,
  initialDocument?: CvDetail
): UseCvBuilderReturn {
  const [historyState, setCv] = useReducer(
    cvHistoryReducer,
    normalizeLegacyPersonalLinks(initialCv ?? SAMPLE_CV_DATA),
    createInitialHistoryState
  );
  const { current: cv, past, future, hydrated, dirty } = historyState;
  const [saveBusy, setSaveBusy] = useState(false);
  const [settledSave, setSettledSave] = useState<{ cv: CvDetail; outcome: SaveOutcome } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const settledOutcome =
    settledSave?.cv === cv ? settledSave.outcome : loadFailed ? LOAD_FAILED_OUTCOME : null;
  const saveStatus = deriveSaveStatus({
    dirty: dirty || loadFailed,
    busy: saveBusy,
    settled: settledOutcome,
  });
  const saveErrorKind = saveStatus === 'error' ? (settledOutcome?.errorKind ?? 'other') : null;

  const [activeDocumentId, setActiveDocumentId] = useState<string | undefined>(documentId);
  const [remoteNotice, setRemoteNotice] = useState<RemoteAgentNotice | null>(null);
  const [pendingRemoteUpdate, setPendingRemoteUpdate] = useState<PendingRemoteUpdate | null>(null);
  const { versions, legacyVersions, openVersions, addVersion } = useCvVersions();
  const [activeTab, setActiveTab] = useState<BuilderSectionTab>('basics');
  const { selection, setSelection, viewMode, setViewMode } = useWorkbenchUrlSync({
    initialUrlParams,
    activeDocumentId,
    hydrated,
    cvContent: cv.content,
  });
  const [hoveredTemplateId, setHoveredTemplateId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const { targetJd, setTargetJd, openTargetJd, flushTargetJd, renameTargetJd } = useTargetJd();
  const [renderedPageCount, setRenderedPageCount] = useState<number>(1);
  const [aiFocusContext, setAiFocusContext] = useState<AiFocusContext | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<PendingAiPrompt | null>(null);

  const deferredCv = useDeferredValue(cv);
  const atsResult = useMemo(
    () => evaluateAtsCompliance(deferredCv, targetJd),
    [deferredCv, targetJd],
  );

  const dirtyRef = useRef(dirty);
  const cvRef = useRef(cv);
  const atsScoreRef = useRef(atsResult.score);
  // The CV the current ATS score was computed from (evaluation reads the deferred value).
  const atsScoredCvRef = useRef(deferredCv);
  const mirrorTimerRef = useRef<number | null>(null);
  const pendingMirrorRef = useRef<CvDetail | null>(null);
  // Only timestamps the server gave; a local one would make the server refuse our next save.
  const serverUpdatedAtRef = useRef<string | null>(null);
  const documentIdRef = useRef<string | undefined>(documentId);
  const [writeLog] = useState(createWriteLog);
  const saveQueueRef = useRef<SaveQueue | null>(null);
  const mountedRef = useRef(false);
  // Until the CV is loaded the screen shows starter content, which must not be saved as the CV.
  const hydratedRef = useRef(false);
  const hydratedDocumentRef = useRef<string | null>(null);
  // The document could not be loaded, so the screen shows starter content that must not replace it.
  const loadFailedRef = useRef(false);
  // The CV on screen when the workspace was cleared (sign-out); it must not be written back.
  const clearedCvRef = useRef<CvDetail | null>(null);
  const remoteRecordRef = useRef<StoredDocumentRecord | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    dirtyRef.current = dirty;
    cvRef.current = cv;
    atsScoreRef.current = atsResult.score;
    atsScoredCvRef.current = deferredCv;
  }, [dirty, cv, atsResult.score, deferredCv]);

  /** Writes the draft now; returns whether the browser kept it. */
  const writeMirror = useCallback(
    (snapshotCv: CvDetail): boolean => {
      if (mirrorTimerRef.current !== null) {
        window.clearTimeout(mirrorTimerRef.current);
        mirrorTimerRef.current = null;
      }
      pendingMirrorRef.current = null;
      const isDocument = hydratedRef.current && !loadFailedRef.current;
      if (!mountedRef.current || !isDocument || snapshotCv === clearedCvRef.current) return false;
      const record: DraftRecord = {
        ...snapshotCv,
        // Loading a sample or importing gives the content another id; it is still this document.
        id: documentIdRef.current ?? snapshotCv.id,
        draftSavedAt: new Date().toISOString(),
        pendingWrites: writeLog.pending(),
        serverUpdatedAt: serverUpdatedAtRef.current,
      };
      return writeScopedJson(WORKSPACE_KEYS.activeDraft, record);
    },
    [writeLog]
  );

  const flushMirror = useCallback(() => {
    if (pendingMirrorRef.current) writeMirror(pendingMirrorRef.current);
  }, [writeMirror]);

  // Unload path: an edit made within the autosave debounce is only in cvRef, so mirror it too.
  const flushMirrorForUnload = useCallback(() => {
    pendingMirrorRef.current = selectUnloadMirror(
      dirtyRef.current,
      pendingMirrorRef.current,
      cvRef.current
    );
    flushMirror();
  }, [flushMirror]);

  const scheduleMirror = useCallback(
    (snapshotCv: CvDetail) => {
      if (!mountedRef.current) return;
      pendingMirrorRef.current = snapshotCv;
      if (mirrorTimerRef.current !== null) window.clearTimeout(mirrorTimerRef.current);
      mirrorTimerRef.current = window.setTimeout(flushMirror, LOCAL_MIRROR_DEBOUNCE_MS);
    },
    [flushMirror]
  );

  const noteServerVersion = useCallback((updatedAt: string | null) => {
    if (!isNewerTimestamp(updatedAt, serverUpdatedAtRef.current)) return;
    serverUpdatedAtRef.current = updatedAt;
    if (documentIdRef.current && updatedAt) rememberServerVersion(documentIdRef.current, updatedAt);
  }, []);

  /** The CV got its first id, or a guest import gave it another one: everything follows. */
  const adoptDocumentId = useCallback(
    (nextId: string) => {
      const prevId = documentIdRef.current;
      if (prevId === nextId) return;
      flushTargetJd();
      moveDocumentScopedData(prevId ?? UNSAVED_DOCUMENT_KEY, nextId);
      documentIdRef.current = nextId;
      serverUpdatedAtRef.current = null;
      if (hydratedDocumentRef.current !== null) hydratedDocumentRef.current = nextId;
      renameTargetJd(nextId);
      openVersions(nextId);
      setActiveDocumentId(nextId);
      if (!mountedRef.current) return;
      const url = new URL(window.location.href);
      if (prevId !== undefined && url.searchParams.get('id') !== prevId) return;
      url.searchParams.set('id', nextId);
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    },
    [flushTargetJd, openVersions, renameTargetJd]
  );

  const showRemoteVersion = useCallback((record: StoredDocumentRecord, info: RemoteAgentNotice) => {
    remoteRecordRef.current = record;
    setPendingRemoteUpdate({
      ...info,
      cv: normalizeLegacyPersonalLinks(toCvDetail(record, cvRef.current)),
      serverUpdatedAt: record.updatedAt,
    });
  }, []);

  /** 409: either our own earlier save whose answer we missed, or somebody else's change. */
  const resolveConflict = useCallback(
    async (docId: string, stored: boolean): Promise<SaveOutcome> => {
      let latest: StoredDocumentRecord;
      try {
        latest = await fetchServerDocument(docId);
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        return resolveSaveOutcome({ savedOnServer: false, hasSession: true, httpStatus, stored });
      }
      const conflict = resolveSaveOutcome({
        savedOnServer: false,
        hasSession: true,
        httpStatus: 409,
        stored,
      });
      const fingerprint = documentFingerprint(toCvDetail(latest, cvRef.current));
      if (writeLog.has(fingerprint) || fingerprint === documentFingerprint(cvRef.current)) {
        noteServerVersion(latest.updatedAt);
        return { ...conflict, conflict: false, autoRetry: true, resend: true };
      }
      showRemoteVersion(latest, { clientName: 'MCP Agent', toolName: 'update' });
      return conflict;
    },
    [noteServerVersion, showRemoteVersion, writeLog]
  );

  const markLoaded = useCallback(() => {
    loadFailedRef.current = false;
    setLoadFailed(false);
  }, []);

  /** The document never loaded: get it first, and let the user choose if they typed meanwhile. */
  const loadMissingDocument = useCallback(
    async (docId: string): Promise<SaveOutcome> => {
      const event = { hasSession: true, httpStatus: null, stored: false };
      let latest: StoredDocumentRecord;
      try {
        latest = await fetchServerDocument(docId);
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        return resolveSaveOutcome({ ...event, savedOnServer: false, httpStatus });
      }
      if (dirtyRef.current) {
        // Still marked as not loaded: until the user chooses, nothing may replace the stored CV.
        showRemoteVersion(latest, { clientName: 'MCP Agent', toolName: 'update' });
        return resolveSaveOutcome({ ...event, savedOnServer: false, httpStatus: 409 });
      }
      markLoaded();
      noteServerVersion(latest.updatedAt);
      upsertLocalDocument(latest);
      setCv({
        __op: 'hydrate',
        cv: normalizeLegacyPersonalLinks(toCvDetail(latest, cvRef.current)),
      });
      return resolveSaveOutcome({ ...event, savedOnServer: true });
    },
    [markLoaded, noteServerVersion, showRemoteVersion]
  );

  const sendSnapshot = useCallback(
    async (snapshotCv: CvDetail, opts: { keepalive: boolean }): Promise<SaveOutcome> => {
      const docId = documentIdRef.current;
      if (!docId) {
        return resolveSaveOutcome({
          savedOnServer: false,
          hasSession: false,
          httpStatus: null,
          stored: writeMirror(snapshotCv),
        });
      }
      if (loadFailedRef.current) return loadMissingDocument(docId);

      const fingerprint = documentFingerprint(snapshotCv);
      writeLog.sent(fingerprint);
      // Unload path: write the mirror now (the debounce timer may never fire).
      if (opts.keepalive) writeMirror(snapshotCv);
      else scheduleMirror(snapshotCv);
      // A newer edit has its own save coming, and its draft must not be replaced by this one.
      const keepCopy = () => snapshotCv === cvRef.current && writeMirror(snapshotCv);

      // Pair the score with the CV it was computed from; omit it when it lags the snapshot.
      const patch = {
        title: snapshotCv.title,
        templateId: snapshotCv.templateId,
        atsScore: atsScoredCvRef.current === snapshotCv ? atsScoreRef.current : undefined,
        designConfig: snapshotCv.designConfig,
        content: snapshotCv.content,
        expectedUpdatedAt: serverUpdatedAtRef.current ?? undefined,
      };
      try {
        const result = await saveWorkspaceDocument(docId, patch, {
          // Browsers refuse large keepalive bodies; a plain request still works if the page lives.
          keepalive: opts.keepalive && buildUnloadPatch(patch) !== null,
        });
        if (result.documentId !== docId) adoptDocumentId(result.documentId);
        if (result.source === 'server') {
          writeLog.confirmed(fingerprint);
          noteServerVersion(result.document?.updatedAt ?? null);
          return resolveSaveOutcome({ ...result, savedOnServer: true });
        }
        if (result.hasSession) writeLog.lost(fingerprint);
        else writeLog.refused(fingerprint);
        const kept = keepCopy();
        return resolveSaveOutcome({ ...result, savedOnServer: false, stored: kept || result.stored });
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        if (httpStatus === null) writeLog.lost(fingerprint);
        else writeLog.refused(fingerprint);
        const stored = keepCopy();
        if (httpStatus === 409) return resolveConflict(documentIdRef.current ?? docId, stored);
        return resolveSaveOutcome({ savedOnServer: false, hasSession: true, httpStatus, stored });
      }
    },
    [
      adoptDocumentId,
      loadMissingDocument,
      noteServerVersion,
      resolveConflict,
      scheduleMirror,
      writeLog,
      writeMirror,
    ]
  );

  useAgentEvents({
    enabled: Boolean(activeDocumentId),
    onEvent: useCallback(
      (event) => {
        if (event.type !== 'document.updated' || !activeDocumentId || event.documentId !== activeDocumentId) {
          return;
        }
        void fetchServerDocument(activeDocumentId)
          .then((doc) => {
            // Our own later save is already on screen.
            if (isNewerTimestamp(serverUpdatedAtRef.current, doc.updatedAt)) return;
            const info: RemoteAgentNotice = {
              clientName: event.clientName || 'MCP Agent',
              toolName: event.toolName || 'update',
              versionId: event.versionId,
            };
            if (dirtyRef.current) {
              showRemoteVersion(doc, info);
              return;
            }
            upsertLocalDocument(doc);
            noteServerVersion(doc.updatedAt);
            setCv({
              __op: 'remoteSync',
              cv: normalizeLegacyPersonalLinks(toCvDetail(doc, cvRef.current)),
            });
            setRemoteNotice(info);
          })
          .catch(() => {
            // Unreachable: the next save finds the change and asks the user.
          });
      },
      [activeDocumentId, noteServerVersion, showRemoteVersion]
    ),
  });

  const ensurePersistedDocument = useCallback(async (): Promise<string> => {
    await ensureSession();
    if (documentIdRef.current) {
      adoptDocumentId(resolveMigratedDocumentId(documentIdRef.current));
      return documentIdRef.current;
    }
    const currentCv = cvRef.current;
    const created = await createWorkspaceDocument({
      docType: 'resume',
      title: currentCv.title || currentCv.content.personalInfo.fullName || 'Untitled Resume',
      templateId: currentCv.templateId,
      designConfig: currentCv.designConfig,
      content: currentCv.content,
    });
    adoptDocumentId(created.id);
    noteServerVersion(serverUpdatedAtOf(created));
    return created.id;
  }, [adoptDocumentId, noteServerVersion]);

  const clearRemoteNotice = useCallback(() => setRemoteNotice(null), []);
  const acceptRemoteUpdate = useCallback(() => {
    if (!pendingRemoteUpdate) return;
    saveQueueRef.current?.cancel();
    markLoaded();
    noteServerVersion(pendingRemoteUpdate.serverUpdatedAt ?? null);
    // Both local copies still hold the edits the user just gave up; they must not come back.
    const record = remoteRecordRef.current;
    if (record) {
      upsertLocalDocument(record);
      writeMirror(toCvDetail(record, pendingRemoteUpdate.cv));
    }
    setCv({ __op: 'remoteSync', cv: pendingRemoteUpdate.cv });
    setPendingRemoteUpdate(null);
  }, [markLoaded, noteServerVersion, pendingRemoteUpdate, writeMirror]);
  const dismissRemoteUpdate = useCallback(() => {
    markLoaded();
    noteServerVersion(pendingRemoteUpdate?.serverUpdatedAt ?? null);
    setPendingRemoteUpdate(null);
    saveQueueRef.current?.retry();
  }, [markLoaded, noteServerVersion, pendingRemoteUpdate]);
  const retrySave = useCallback(() => saveQueueRef.current?.retry(), []);

  useEffect(() => {
    let superseded = false;
    const raf = requestAnimationFrame(() => {
      void (async () => {
        const docId = documentId ? resolveMigratedDocumentId(documentId) : undefined;
        // The page sent new props for the CV that is already open: keep what is not saved yet.
        const keepScreen = () =>
          superseded ||
          (docId !== undefined && hydratedDocumentRef.current === docId && dirtyRef.current);
        if (keepScreen()) return;
        if (docId) adoptDocumentId(docId);
        openVersions(docId ?? UNSAVED_DOCUMENT_KEY);
        openTargetJd(docId ?? UNSAVED_DOCUMENT_KEY);

        // Malformed local data must not keep the builder from opening.
        const loaded = await loadBuilderDocument({ docId, initialCv, initialDocument }).catch(
          (): LoadedDocument => ({
            baseUpdatedAt: null,
            unsaved: false,
            missing: docId !== undefined,
          })
        );
        // The user may have started typing while the document was on its way.
        if (keepScreen()) return;
        serverUpdatedAtRef.current = loaded.baseUpdatedAt;
        loadFailedRef.current = loaded.missing;
        setLoadFailed(loaded.missing);
        hydratedRef.current = true;
        hydratedDocumentRef.current = docId ?? null;
        setCv({ __op: 'hydrate', cv: loaded.cv, dirty: loaded.unsaved });
      })();
    });
    return () => {
      superseded = true;
      cancelAnimationFrame(raf);
    };
  }, [adoptDocumentId, documentId, initialCv, initialDocument, openTargetJd, openVersions]);

  useEffect(() => {
    if (!hydrated || !dirty) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      saveQueueRef.current?.request();
    }, 450);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [cv, hydrated, dirty, atsResult.score]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushNow = () => {
      flushMirrorForUnload();
      if (!dirtyRef.current || !documentIdRef.current) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      saveQueueRef.current?.flush();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushMirrorForUnload);
    return () => {
      window.removeEventListener('beforeunload', flushMirrorForUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [flushMirrorForUnload]);

  useEffect(() => {
    mountedRef.current = true;
    const queue = createSaveQueue<CvDetail>({
      read: () => cvRef.current,
      hasUnsaved: () =>
        hydratedRef.current &&
        (dirtyRef.current || loadFailedRef.current) &&
        cvRef.current !== clearedCvRef.current,
      send: sendSnapshot,
      onStart: (background) => {
        // A retry nobody asked for leaves the shown status alone until it changes something.
        if (!background) setSaveBusy(true);
      },
      onSettled: (snapshotCv, outcome) => {
        setSaveBusy(false);
        setSettledSave({ cv: snapshotCv, outcome });
        if (outcome.status === 'saved') setCv({ __op: 'markSaved', cv: snapshotCv });
      },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
    saveQueueRef.current = queue;
    window.addEventListener('online', queue.online);
    const unregister = registerWorkspaceCleanupHook(() => {
      clearedCvRef.current = cvRef.current;
      pendingMirrorRef.current = null;
      queue.cancel();
    });
    return () => {
      window.removeEventListener('online', queue.online);
      unregister();
      flushMirrorForUnload();
      queue.dispose();
      mountedRef.current = false;
    };
  }, [flushMirrorForUnload, sendSnapshot]);

  const undo = useCallback(() => setCv({ __op: 'undo' }), []);
  const redo = useCallback(() => setCv({ __op: 'redo' }), []);

  const createVersionSnapshot = useCallback(
    (label?: string) => addVersion(cv, label),
    [addVersion, cv]
  );

  const restoreVersionSnapshot = useCallback(
    (id: string) => {
      const target = [...versions, ...legacyVersions].find((v) => v.id === id);
      if (!target) return;
      setCv((prev) => ({
        ...prev,
        templateId: target.templateId,
        designConfig: target.designConfig,
        content: structuredClone(target.content),
      }));
    },
    [versions, legacyVersions]
  );

  const updateDesignConfig = useCallback((updates: Partial<DesignConfig>) => {
    setCv((prev) => ({
      ...prev,
      designConfig: {
        ...DEFAULT_DESIGN_BASE,
        ...(prev.designConfig ?? {}),
        ...updates,
      },
    }));
  }, []);

  const resetDesignConfig = useCallback(() => {
    setCv((prev) => ({ ...prev, designConfig: undefined }));
  }, []);

  const setIndustryPreset = useCallback((industry: IndustryPresetId) => {
    const preset = getIndustryPreset(industry);
    setCv((prev) => ({
      ...prev,
      designConfig: {
        ...DEFAULT_DESIGN_BASE,
        ...(prev.designConfig ?? {}),
        industry,
        sectionOrder: [...preset.sectionOrder],
      },
    }));
  }, []);

  const moveSectionOrder = useCallback(
    (
      key: ResumeSectionOrderKey,
      direction: 'up' | 'down',
      visibleKeys?: readonly ResumeSectionOrderKey[]
    ) => {
      setCv((prev) => moveSectionOrderInCv(prev, key, direction, visibleKeys));
    },
    []
  );

  const reorderSectionOrder = useCallback(
    (
      key: ResumeSectionOrderKey,
      toVisibleIndex: number,
      visibleKeys?: readonly ResumeSectionOrderKey[]
    ) => {
      setCv((prev) => reorderSectionOrderInCv(prev, key, toVisibleIndex, visibleKeys));
    },
    []
  );

  const syncSkillFallbackSelection = useCallback(
    (sectionId: ListSectionId, nextCv: CvDetail, prevSkills: CvDetail['content']['skills']) => {
      if (
        sectionId === 'skills' &&
        selection?.kind === 'item' &&
        selection.sectionId === 'skills' &&
        selection.itemId.startsWith('skill-')
      ) {
        const oldIdx = Number(selection.itemId.slice('skill-'.length));
        const tracked = prevSkills[oldIdx];
        if (tracked && !tracked.id) {
          const newIdx = nextCv.content.skills.indexOf(tracked);
          if (newIdx >= 0 && newIdx !== oldIdx) {
            setSelection(
              { kind: 'item', sectionId: 'skills', itemId: `skill-${newIdx}` },
              { replace: true }
            );
          }
        }
      }
    },
    [selection, setSelection]
  );

  const moveSectionItem = useCallback(
    (
      sectionId: ListSectionId,
      itemId: string,
      direction: 'up' | 'down',
      opts?: { visibleOnly?: boolean }
    ) => {
      const snap = cvRef.current;
      const previewNext = moveSectionItemInCv(snap, sectionId, itemId, direction, opts);
      syncSkillFallbackSelection(sectionId, previewNext, snap.content.skills);
      setCv((prev) => moveSectionItemInCv(prev, sectionId, itemId, direction, opts));
    },
    [syncSkillFallbackSelection]
  );

  const reorderSectionItem = useCallback(
    (sectionId: ListSectionId, fromItemId: string, toIndex: number) => {
      const snap = cvRef.current;
      const previewNext = reorderSectionItemInCv(snap, sectionId, fromItemId, toIndex);
      syncSkillFallbackSelection(sectionId, previewNext, snap.content.skills);
      setCv((prev) => reorderSectionItemInCv(prev, sectionId, fromItemId, toIndex));
    },
    [syncSkillFallbackSelection]
  );

  const reorderSectionItemRelative = useCallback(
    (
      sectionId: ListSectionId,
      fromItemId: string,
      targetItemId: string,
      placement: 'before' | 'after'
    ) => {
      const snap = cvRef.current;
      const previewNext = reorderSectionItemRelativeToId(
        snap,
        sectionId,
        fromItemId,
        targetItemId,
        placement
      );
      syncSkillFallbackSelection(sectionId, previewNext, snap.content.skills);
      setCv((prev) =>
        reorderSectionItemRelativeToId(prev, sectionId, fromItemId, targetItemId, placement)
      );
    },
    [syncSkillFallbackSelection]
  );

  const reorderEntryHighlights = useCallback(
    (
      sectionId: HighlightSectionId,
      itemId: string,
      fromIndex: number,
      toIndex: number
    ) => {
      setCv((prev) => reorderEntryHighlightsInCv(prev, sectionId, itemId, fromIndex, toIndex));
    },
    []
  );

  const updateCustomSectionTitle = useCallback((key: ResumeSectionOrderKey, title: string) => {
    setCv((prev) => {
      const nextTitles = { ...(prev.designConfig?.sectionTitles ?? {}) };
      if (!title.trim()) {
        delete nextTitles[key];
      } else {
        nextTitles[key] = title;
      }
      return {
        ...prev,
        designConfig: {
          ...DEFAULT_DESIGN_BASE,
          ...(prev.designConfig ?? {}),
          sectionTitles: nextTitles,
        },
      };
    });
  }, []);

  const importCvData = useCallback(
    (nextCv: CvDetail) => setCv(normalizeLegacyPersonalLinks(nextCv)),
    []
  );

  const applyInlinePatch = useCallback(
    (coalesceKey: string, updater: (prev: CvDetail) => CvDetail) => {
      setCv({ __op: 'coalesce', key: coalesceKey, updater });
    },
    []
  );

  const insertEntryHighlight = useCallback(
    (sectionId: HighlightSectionId, itemId: string, afterIndex?: number): number => {
      const currentList = (cvRef.current.content[sectionId] ?? []) as Array<{
        id?: string;
        highlights?: string[];
      }>;
      const targetEntry = currentList.find((item) => item.id === itemId);
      const currentHighlights = targetEntry?.highlights ?? [];
      const insertAt =
        typeof afterIndex === 'number' && afterIndex >= 0
          ? Math.min(currentHighlights.length, afterIndex + 1)
          : currentHighlights.length;

      setCv((prev) => {
        const list = (prev.content[sectionId] ?? []) as Array<{
          id?: string;
          highlights?: string[];
        }>;
        return {
          ...prev,
          content: {
            ...prev.content,
            [sectionId]: list.map((item) => {
              if (item.id !== itemId) return item;
              const prevHighlights = [...(item.highlights ?? [])];
              const idx =
                typeof afterIndex === 'number' && afterIndex >= 0
                  ? Math.min(prevHighlights.length, afterIndex + 1)
                  : prevHighlights.length;
              prevHighlights.splice(idx, 0, '');
              return { ...item, highlights: prevHighlights };
            }),
          },
        };
      });

      return insertAt;
    },
    []
  );

  const removeEntryHighlight = useCallback(
    (sectionId: HighlightSectionId, itemId: string, index: number) => {
      setCv((prev) => {
        const list = (prev.content[sectionId] ?? []) as Array<{
          id?: string;
          highlights?: string[];
        }>;
        return {
          ...prev,
          content: {
            ...prev.content,
            [sectionId]: list.map((item) => {
              if (item.id !== itemId) return item;
              const nextHighlights = (item.highlights ?? []).filter((_, i) => i !== index);
              return { ...item, highlights: nextHighlights };
            }),
          },
        };
      });
    },
    []
  );

  const updatePersonalInfo = useCallback((field: string, value: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        personalInfo: setPersonalInfoField(prev.content.personalInfo, field, value),
      },
    }));
  }, []);

  const updateSummary = useCallback((summary: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        personalInfo: { ...prev.content.personalInfo, summary },
      },
    }));
  }, []);

  const addExperience = useCallback(() => {
    setCv((prev) =>
      prependSectionItem(prev, 'experience', {
        id: crypto.randomUUID(),
        company: 'Organization Name',
        position: 'Role Title',
        location: '',
        startDate: '2023-01',
        endDate: null,
        isCurrentRole: true,
        hidden: false,
        highlights: ['Led key initiatives delivering measurable impact across operations.'],
      })
    );
  }, []);
  const updateExperience = useCallback(
    (id: string, updates: Partial<ExperienceEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'experience', id, updates)),
    []
  );
  const removeExperience = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'experience', id)),
    []
  );
  const toggleExperienceVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'experience', id)),
    []
  );

  const addEducation = useCallback(() => {
    setCv((prev) =>
      prependSectionItem(prev, 'education', {
        id: crypto.randomUUID(),
        institution: 'University / Institute',
        degree: 'Bachelor / Master Degree',
        field: 'Major / Specialization',
        startDate: '2018-09',
        endDate: '2022-05',
        gpa: '',
        hidden: false,
        highlights: [],
      })
    );
  }, []);
  const updateEducation = useCallback(
    (id: string, updates: Partial<EducationEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'education', id, updates)),
    []
  );
  const removeEducation = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'education', id)),
    []
  );
  const toggleEducationVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'education', id)),
    []
  );

  const addProject = useCallback(() => {
    setCv((prev) =>
      prependSectionItem(prev, 'projects', {
        id: crypto.randomUUID(),
        name: 'New Project / Initiative',
        description: 'Key initiative or case study summary.',
        url: '',
        technologies: [],
        hidden: false,
        highlights: ['Delivered 30% improvement in target outcome through structured execution.'],
      })
    );
  }, []);
  const updateProject = useCallback(
    (id: string, updates: Partial<ProjectEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'projects', id, updates)),
    []
  );
  const removeProject = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'projects', id)),
    []
  );
  const toggleProjectVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'projects', id)),
    []
  );

  const addSkill = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'skills', {
        id: crypto.randomUUID(),
        name: 'Core Competencies',
        category: 'General',
        proficiency: 'advanced',
        level: 4,
        keywords: [],
        hidden: false,
      })
    );
  }, []);
  const updateSkill = useCallback((nameOrId: string, updates: Partial<Skill>) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((item) =>
          item.id === nameOrId || item.name === nameOrId ? { ...item, ...updates } : item
        ),
      },
    }));
  }, []);
  const removeSkill = useCallback((nameOrId: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.filter(
          (item, idx) => item.id !== nameOrId && item.name !== nameOrId && `skill-${idx}` !== nameOrId
        ),
      },
    }));
  }, []);
  const toggleSkillVisibility = useCallback((nameOrId: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((item, idx) =>
          item.id === nameOrId || item.name === nameOrId || `skill-${idx}` === nameOrId
            ? { ...item, hidden: !item.hidden }
            : item
        ),
      },
    }));
  }, []);
  const addSkillKeyword = useCallback((nameOrId: string, keyword: string) => {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((item) =>
          item.id === nameOrId || item.name === nameOrId
            ? { ...item, keywords: [...(item.keywords || []), trimmed] }
            : item
        ),
      },
    }));
  }, []);
  const removeSkillKeyword = useCallback((nameOrId: string, keyword: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((item) =>
          item.id === nameOrId || item.name === nameOrId
            ? { ...item, keywords: (item.keywords || []).filter((k) => k !== keyword) }
            : item
        ),
      },
    }));
  }, []);

  const addLanguage = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'languages', {
        id: crypto.randomUUID(),
        language: 'English',
        fluency: 'fluent',
        certification: '',
        hidden: false,
      })
    );
  }, []);
  const updateLanguage = useCallback(
    (id: string, updates: Partial<LanguageEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'languages', id, updates)),
    []
  );
  const removeLanguage = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'languages', id)),
    []
  );
  const toggleLanguageVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'languages', id)),
    []
  );

  const addCertification = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'certifications', {
        id: crypto.randomUUID(),
        title: 'Professional Certification / License',
        issuer: 'Issuing Organization',
        date: new Date().getFullYear().toString(),
        url: '',
        description: '',
        hidden: false,
      })
    );
  }, []);
  const updateCertification = useCallback(
    (id: string, updates: Partial<CertificationEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'certifications', id, updates)),
    []
  );
  const removeCertification = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'certifications', id)),
    []
  );
  const toggleCertificationVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'certifications', id)),
    []
  );

  const addProfile = useCallback((network = 'LinkedIn') => {
    setCv((prev) =>
      appendSectionItem(prev, 'profiles', {
        id: crypto.randomUUID(),
        network,
        username: '',
        url: '',
        hidden: false,
      })
    );
  }, []);
  const updateProfile = useCallback(
    (id: string, updates: Partial<ProfileEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'profiles', id, updates)),
    []
  );
  const removeProfile = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'profiles', id)),
    []
  );
  const toggleProfileVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'profiles', id)),
    []
  );

  const addAward = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'awards', {
        id: crypto.randomUUID(),
        title: '',
        awarder: '',
        date: new Date().getFullYear().toString(),
        url: '',
        description: '',
        hidden: false,
      })
    );
  }, []);
  const updateAward = useCallback(
    (id: string, updates: Partial<AwardEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'awards', id, updates)),
    []
  );
  const removeAward = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'awards', id)),
    []
  );
  const toggleAwardVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'awards', id)),
    []
  );

  const addInterest = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'interests', {
        id: crypto.randomUUID(),
        name: '',
        keywords: [],
        hidden: false,
      })
    );
  }, []);
  const updateInterest = useCallback(
    (id: string, updates: Partial<InterestEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'interests', id, updates)),
    []
  );
  const removeInterest = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'interests', id)),
    []
  );
  const toggleInterestVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'interests', id)),
    []
  );
  const addInterestKeyword = useCallback((id: string, keyword: string) => {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        interests: (prev.content.interests || []).map((item) =>
          item.id === id && !(item.keywords || []).includes(trimmed)
            ? { ...item, keywords: [...(item.keywords || []), trimmed] }
            : item
        ),
      },
    }));
  }, []);
  const removeInterestKeyword = useCallback((id: string, keyword: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        interests: (prev.content.interests || []).map((item) =>
          item.id === id
            ? { ...item, keywords: (item.keywords || []).filter((k) => k !== keyword) }
            : item
        ),
      },
    }));
  }, []);

  const addVolunteer = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'volunteer', {
        id: crypto.randomUUID(),
        organization: '',
        position: '',
        location: '',
        startDate: '',
        endDate: null,
        isCurrentRole: false,
        url: '',
        highlights: [''],
        hidden: false,
      })
    );
  }, []);
  const updateVolunteer = useCallback(
    (id: string, updates: Partial<VolunteerEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'volunteer', id, updates)),
    []
  );
  const removeVolunteer = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'volunteer', id)),
    []
  );
  const toggleVolunteerVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'volunteer', id)),
    []
  );

  const addReference = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'references', {
        id: crypto.randomUUID(),
        name: '',
        position: '',
        company: '',
        email: '',
        phone: '',
        description: '',
        hidden: false,
      })
    );
  }, []);
  const updateReference = useCallback(
    (id: string, updates: Partial<ReferenceEntry>) =>
      setCv((prev) => patchSectionItemById(prev, 'references', id, updates)),
    []
  );
  const removeReference = useCallback(
    (id: string) => setCv((prev) => removeSectionItemById(prev, 'references', id)),
    []
  );
  const toggleReferenceVisibility = useCallback(
    (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, 'references', id)),
    []
  );

  const setTemplate = useCallback((templateId: string) => {
    setCv((prev) => ({ ...prev, templateId }));
  }, []);
  const loadSampleCv = useCallback(
    () => setCv(normalizeLegacyPersonalLinks(SAMPLE_CV_DATA)),
    []
  );
  const resetToBlankCv = useCallback(
    () => setCv({ ...BLANK_CV, id: crypto.randomUUID() }),
    []
  );
  const clearPendingAiPrompt = useCallback(() => {
    setPendingAiPrompt(null);
  }, []);
  const askAiWithContext = useCallback(
    (focus: AiFocusContext | null, prompt?: string, opts?: { autoSend?: boolean }) => {
      if (focus) {
        setAiFocusContext(focus);
      }
      if (prompt && prompt.trim()) {
        setPendingAiPrompt({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          text: prompt.trim(),
          autoSend: Boolean(opts?.autoSend),
        });
      }
      setViewMode('ai');
    },
    [setViewMode]
  );
  const applyAiCvUpdater = useCallback((updater: (prev: CvDetail) => CvDetail) => {
    setCv(updater);
  }, []);

  return {
    documentId: activeDocumentId,
    ensurePersistedDocument,
    remoteNotice,
    clearRemoteNotice,
    pendingRemoteUpdate,
    acceptRemoteUpdate,
    dismissRemoteUpdate,
    cv,
    activeTab,
    setActiveTab,
    selection,
    setSelection,
    viewMode,
    setViewMode,
    hoveredTemplateId,
    setHoveredTemplateId,
    zoom,
    setZoom,
    targetJd,
    setTargetJd,
    atsResult,
    saveStatus,
    saveErrorKind,
    retrySave,
    renderedPageCount,
    setRenderedPageCount,
    aiFocusContext,
    setAiFocusContext,
    pendingAiPrompt,
    clearPendingAiPrompt,
    askAiWithContext,
    applyAiCvUpdater,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    versions,
    legacyVersions,
    createVersionSnapshot,
    restoreVersionSnapshot,
    updateDesignConfig,
    resetDesignConfig,
    setIndustryPreset,
    moveSectionOrder,
    reorderSectionOrder,
    moveSectionItem,
    reorderSectionItem,
    reorderSectionItemRelative,
    reorderEntryHighlights,
    updateCustomSectionTitle,
    applyInlinePatch,
    insertEntryHighlight,
    removeEntryHighlight,
    importCvData,
    updatePersonalInfo,
    updateSummary,
    addProfile,
    updateProfile,
    removeProfile,
    toggleProfileVisibility,
    addExperience,
    updateExperience,
    removeExperience,
    toggleExperienceVisibility,
    addEducation,
    updateEducation,
    removeEducation,
    toggleEducationVisibility,
    addProject,
    updateProject,
    removeProject,
    toggleProjectVisibility,
    addSkill,
    updateSkill,
    removeSkill,
    toggleSkillVisibility,
    addSkillKeyword,
    removeSkillKeyword,
    addLanguage,
    updateLanguage,
    removeLanguage,
    toggleLanguageVisibility,
    addCertification,
    updateCertification,
    removeCertification,
    toggleCertificationVisibility,
    addAward,
    updateAward,
    removeAward,
    toggleAwardVisibility,
    addInterest,
    updateInterest,
    removeInterest,
    toggleInterestVisibility,
    addInterestKeyword,
    removeInterestKeyword,
    addVolunteer,
    updateVolunteer,
    removeVolunteer,
    toggleVolunteerVisibility,
    addReference,
    updateReference,
    removeReference,
    toggleReferenceVisibility,
    setTemplate,
    loadSampleCv,
    resetToBlankCv,
  };
}
