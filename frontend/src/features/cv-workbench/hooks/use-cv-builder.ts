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
import { ensureSession } from '@/lib/auth/ensure-session';
import { useAgentEvents } from '@/lib/agent-events';
import {
  createWorkspaceDocument,
  fetchWorkspaceDocumentById,
  readScopedJson,
  toCvDetail,
  updateWorkspaceDocument,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace-store';
import { SAMPLE_CV_DATA } from '../lib/sample-data';
import { buildUnloadPatch } from '../lib/unload-patch';
import { selectUnloadMirror } from '../lib/unload-mirror';
import { pickNewerDraft, type DraftRecord } from '../lib/draft-recovery';
import type { EditorSelection, ListSectionId } from '../lib/editor-selection';
import type { HighlightSectionId } from '../lib/inline-field-binding';
import type { BuilderViewMode, WorkbenchUrlParams } from '../lib/workbench-url-state';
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
  xrayMode: boolean;
  toggleXray: () => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  targetJd: string;
  setTargetJd: (jd: string) => void;
  atsResult: AtsEvaluationResult;
  saveStatus: 'saved' | 'saving';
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
  versions: CvVersionSnapshot[];
  createVersionSnapshot: (label?: string) => void;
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
  const [isSavingToServer, setIsSavingToServer] = useState(false);
  const saveStatus: 'saved' | 'saving' = dirty || isSavingToServer ? 'saving' : 'saved';

  const [activeDocumentId, setActiveDocumentId] = useState<string | undefined>(documentId);
  const [remoteNotice, setRemoteNotice] = useState<RemoteAgentNotice | null>(null);
  const [pendingRemoteUpdate, setPendingRemoteUpdate] = useState<PendingRemoteUpdate | null>(null);
  const [versions, setVersions] = useState<CvVersionSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<BuilderSectionTab>('basics');
  const { selection, setSelection, viewMode, setViewMode } = useWorkbenchUrlSync({
    initialUrlParams,
    activeDocumentId,
    hydrated,
    cvContent: cv.content,
  });
  const [hoveredTemplateId, setHoveredTemplateId] = useState<string | null>(null);
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const [targetJd, setTargetJd] = useState<string>('');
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
  const serverUpdatedAtRef = useRef<string | null>(null);
  const inFlightSaveRef = useRef(false);
  const saveSeqRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    dirtyRef.current = dirty;
    cvRef.current = cv;
    atsScoreRef.current = atsResult.score;
    atsScoredCvRef.current = deferredCv;
  }, [dirty, cv, atsResult.score, deferredCv]);

  const flushMirror = useCallback(() => {
    if (mirrorTimerRef.current !== null) {
      window.clearTimeout(mirrorTimerRef.current);
      mirrorTimerRef.current = null;
    }
    const pending = pendingMirrorRef.current;
    if (!pending) return;
    pendingMirrorRef.current = null;
    const record: DraftRecord = { ...pending, draftSavedAt: new Date().toISOString() };
    writeScopedJson(WORKSPACE_KEYS.activeDraft, record);
  }, []);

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
      pendingMirrorRef.current = snapshotCv;
      if (mirrorTimerRef.current !== null) window.clearTimeout(mirrorTimerRef.current);
      mirrorTimerRef.current = window.setTimeout(flushMirror, LOCAL_MIRROR_DEBOUNCE_MS);
    },
    [flushMirror]
  );

  const flushSaveToServer = useCallback(
    async (snapshotCv: CvDetail, score: number, opts?: { keepalive?: boolean }) => {
      if (opts?.keepalive) {
        // Unload path: write the mirror now (the debounce timer may never fire).
        pendingMirrorRef.current = snapshotCv;
        flushMirror();
      } else {
        scheduleMirror(snapshotCv);
      }

      if (!activeDocumentId) {
        setCv({ __op: 'markSaved' });
        return;
      }

      // Pair the score with the CV it was computed from; omit it when it lags the snapshot.
      const patch = {
        title: snapshotCv.title,
        templateId: snapshotCv.templateId,
        atsScore: atsScoredCvRef.current === snapshotCv ? score : undefined,
        designConfig: snapshotCv.designConfig,
        content: snapshotCv.content,
        expectedUpdatedAt: serverUpdatedAtRef.current ?? undefined,
      };
      let body: typeof patch | null = patch;
      if (opts?.keepalive) {
        body = buildUnloadPatch(patch) as typeof patch | null;
        // Too large for keepalive: rely on the local mirror, recovered on next load.
        if (!body) return;
      }

      const seq = ++saveSeqRef.current;
      inFlightSaveRef.current = true;
      setIsSavingToServer(true);

      try {
        const saved = await updateWorkspaceDocument(activeDocumentId, body, {
          keepalive: opts?.keepalive,
        });
        if (saved?.updatedAt) {
          serverUpdatedAtRef.current = saved.updatedAt;
        }
        if (seq === saveSeqRef.current) {
          setCv({ __op: 'markSaved' });
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && !opts?.keepalive) {
          const latest = await fetchWorkspaceDocumentById(activeDocumentId);
          if (latest) {
            setPendingRemoteUpdate({
              clientName: 'MCP Agent',
              toolName: 'update',
              cv: normalizeLegacyPersonalLinks(toCvDetail(latest, snapshotCv)),
              serverUpdatedAt: latest.updatedAt,
            });
          }
        }
      } finally {
        if (seq === saveSeqRef.current) {
          inFlightSaveRef.current = false;
          setIsSavingToServer(false);
        }
      }
    },
    [activeDocumentId, flushMirror, scheduleMirror]
  );

  useAgentEvents({
    enabled: Boolean(activeDocumentId),
    onEvent: useCallback(
      (event) => {
        if (event.type !== 'document.updated' || !activeDocumentId || event.documentId !== activeDocumentId) {
          return;
        }
        void fetchWorkspaceDocumentById(activeDocumentId).then((doc) => {
          if (!doc) return;
          const nextCv = normalizeLegacyPersonalLinks(toCvDetail(doc, cvRef.current));
          const info: RemoteAgentNotice = {
            clientName: event.clientName || 'MCP Agent',
            toolName: event.toolName || 'update',
            versionId: event.versionId,
          };
          if (dirtyRef.current || inFlightSaveRef.current) {
            setPendingRemoteUpdate({ ...info, cv: nextCv, serverUpdatedAt: doc.updatedAt });
          } else {
            serverUpdatedAtRef.current = doc.updatedAt;
            setCv({ __op: 'remoteSync', cv: nextCv });
            setRemoteNotice(info);
          }
        });
      },
      [activeDocumentId]
    ),
  });

  const ensurePersistedDocument = useCallback(async (): Promise<string> => {
    await ensureSession();
    if (activeDocumentId) {
      return activeDocumentId;
    }
    const currentCv = cvRef.current;
    const created = await createWorkspaceDocument({
      docType: 'resume',
      title: currentCv.title || currentCv.content.personalInfo.fullName || 'Untitled Resume',
      templateId: currentCv.templateId,
      designConfig: currentCv.designConfig,
      content: currentCv.content,
    });
    serverUpdatedAtRef.current = created.updatedAt;
    setActiveDocumentId(created.id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('id', created.id);
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    }
    return created.id;
  }, [activeDocumentId]);

  const clearRemoteNotice = useCallback(() => setRemoteNotice(null), []);
  const acceptRemoteUpdate = useCallback(() => {
    if (!pendingRemoteUpdate) return;
    if (pendingRemoteUpdate.serverUpdatedAt) {
      serverUpdatedAtRef.current = pendingRemoteUpdate.serverUpdatedAt;
    }
    setCv({ __op: 'remoteSync', cv: pendingRemoteUpdate.cv });
    setPendingRemoteUpdate(null);
  }, [pendingRemoteUpdate]);
  const dismissRemoteUpdate = useCallback(() => {
    if (pendingRemoteUpdate?.serverUpdatedAt) {
      serverUpdatedAtRef.current = pendingRemoteUpdate.serverUpdatedAt;
    }
    setPendingRemoteUpdate(null);
    void flushSaveToServer(cvRef.current, atsScoreRef.current);
  }, [pendingRemoteUpdate, flushSaveToServer]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void (async () => {
        let hydratedCv: CvDetail | undefined;
        let recoveredDraft = false;
        const recover = (serverCv: CvDetail): CvDetail => {
          const picked = pickNewerDraft(
            serverCv,
            readScopedJson<DraftRecord | null>(WORKSPACE_KEYS.activeDraft, null)
          );
          recoveredDraft = picked.useLocal;
          return normalizeLegacyPersonalLinks(picked.cv);
        };
        try {
          if (documentId && initialDocument && initialDocument.id === documentId) {
            // The page already fetched this document on the server; do not fetch it again.
            serverUpdatedAtRef.current = initialDocument.updatedAt;
            hydratedCv = recover(initialDocument);
          } else if (documentId) {
            const doc = await fetchWorkspaceDocumentById(documentId);
            if (doc) {
              serverUpdatedAtRef.current = doc.updatedAt;
              hydratedCv = recover(toCvDetail(doc, initialCv ?? SAMPLE_CV_DATA));
            }
          } else {
            const parsed = readScopedJson<CvDetail | null>(WORKSPACE_KEYS.activeDraft, null);
            if (parsed?.content?.personalInfo) {
              const withTpl =
                initialCv?.templateId && initialCv.templateId !== SAMPLE_CV_DATA.templateId
                  ? { ...parsed, templateId: initialCv.templateId }
                  : parsed;
              hydratedCv = normalizeLegacyPersonalLinks(withTpl);
            }
          }
          const parsedVers = readScopedJson<CvVersionSnapshot[] | null>(
            WORKSPACE_KEYS.versions,
            null
          );
          if (Array.isArray(parsedVers)) {
            setVersions(parsedVers);
          }
        } catch {
          // Ignore malformed local cache
        }
        setCv({ __op: 'hydrate', cv: hydratedCv, dirty: recoveredDraft });
      })();
    });
    return () => cancelAnimationFrame(raf);
  }, [documentId, initialCv, initialDocument]);

  useEffect(() => {
    if (!hydrated || !dirty) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSaveToServer(cv, atsResult.score);
    }, 450);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [cv, hydrated, dirty, atsResult.score, flushSaveToServer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushNow = () => {
      flushMirrorForUnload();
      if (!dirtyRef.current || !activeDocumentId) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void flushSaveToServer(cvRef.current, atsScoreRef.current, { keepalive: true });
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
  }, [activeDocumentId, flushSaveToServer, flushMirrorForUnload]);

  const flushSaveToServerRef = useRef(flushSaveToServer);
  useEffect(() => {
    flushSaveToServerRef.current = flushSaveToServer;
  }, [flushSaveToServer]);

  useEffect(() => {
    return () => {
      flushMirrorForUnload();
      if (!dirtyRef.current) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void flushSaveToServerRef.current(cvRef.current, atsScoreRef.current, { keepalive: true });
    };
  }, [flushMirrorForUnload]);

  const undo = useCallback(() => setCv({ __op: 'undo' }), []);
  const redo = useCallback(() => setCv({ __op: 'redo' }), []);
  const toggleXray = useCallback(() => setXrayMode((prev) => !prev), []);

  const createVersionSnapshot = useCallback(
    (label?: string) => {
      const snap: CvVersionSnapshot = {
        id: crypto.randomUUID(),
        label: label?.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
        templateId: cv.templateId,
        designConfig: cv.designConfig,
        content: structuredClone(cv.content),
        createdAt: new Date().toISOString(),
      };
      setVersions((prev) => {
        const next = [snap, ...prev].slice(0, 30);
        writeScopedJson(WORKSPACE_KEYS.versions, next);
        return next;
      });
    },
    [cv]
  );

  const restoreVersionSnapshot = useCallback(
    (id: string) => {
      const target = versions.find((v) => v.id === id);
      if (!target) return;
      setCv((prev) => ({
        ...prev,
        templateId: target.templateId,
        designConfig: target.designConfig,
        content: structuredClone(target.content),
      }));
    },
    [versions]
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
        personalInfo: { ...prev.content.personalInfo, [field]: value },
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
    xrayMode,
    toggleXray,
    zoom,
    setZoom,
    targetJd,
    setTargetJd,
    atsResult,
    saveStatus,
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
