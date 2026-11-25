/**
 * @file use-cv-builder.ts
 * @description Centralized React state management hook for the Reactive Resume Builder.
 * Composes pure history reducer (`cv-history-reducer.ts`) + generic collection mutators (`cv-collection-mutators.ts`).
 */

'use client';

import { useState, useReducer, useMemo, useCallback, useEffect } from 'react';
import type {
  CvDetail,
  DesignConfig,
  CvVersionSnapshot,
  ExperienceEntry,
  EducationEntry,
  ProjectEntry,
  Skill,
  CertificationEntry,
  ProfileEntry,
  AwardEntry,
  InterestEntry,
  VolunteerEntry,
  ReferenceEntry,
} from '@/contracts/cv.contract';
import {
  fetchWorkspaceDocumentById,
  toCvDetail,
  updateWorkspaceDocument,
} from '@/lib/workspace-store';
import { SAMPLE_CV_DATA } from '../lib/sample-data';
import { evaluateAtsCompliance, type AtsEvaluationResult } from '../lib/ats-evaluator';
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
  | 'awards'
  | 'certifications'
  | 'interests'
  | 'volunteer'
  | 'references'
  | 'jd-matcher';

export type BuilderViewMode = 'split' | 'templates' | 'design' | 'ai' | 'preview' | 'ats';

export interface UseCvBuilderReturn {
  documentId?: string;
  cv: CvDetail;
  activeTab: BuilderSectionTab;
  setActiveTab: (tab: BuilderSectionTab) => void;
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

  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  versions: CvVersionSnapshot[];
  createVersionSnapshot: (label?: string) => void;
  restoreVersionSnapshot: (id: string) => void;

  updateDesignConfig: (updates: Partial<DesignConfig>) => void;
  resetDesignConfig: () => void;
  importCvData: (nextCv: CvDetail) => void;

  updatePersonalInfo: (field: string, value: string) => void;
  updateSummary: (summary: string) => void;

  addProfile: () => void;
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

const DRAFT_STORAGE_KEY = 'ezcv_active_draft_v1';
const VERSIONS_STORAGE_KEY = 'ezcv_versions_v1';

export function useCvBuilder(initialCv?: CvDetail, documentId?: string): UseCvBuilderReturn {
  const [historyState, setCv] = useReducer(
    cvHistoryReducer,
    initialCv ?? SAMPLE_CV_DATA,
    createInitialHistoryState
  );
  const { current: cv, past, future, hydrated, dirty } = historyState;
  const saveStatus: 'saved' | 'saving' = dirty ? 'saving' : 'saved';

  const [versions, setVersions] = useState<CvVersionSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<BuilderSectionTab>('basics');
  const [viewMode, setViewMode] = useState<BuilderViewMode>('split');
  const [hoveredTemplateId, setHoveredTemplateId] = useState<string | null>(null);
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const [targetJd, setTargetJd] = useState<string>('');

  // Hydrate saved document from Cloud/Workspace or localStorage draft
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void (async () => {
        let hydratedCv: CvDetail | undefined;
        try {
          if (documentId) {
            const doc = await fetchWorkspaceDocumentById(documentId);
            if (doc) {
              hydratedCv = toCvDetail(doc, initialCv ?? SAMPLE_CV_DATA);
            }
          } else {
            const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
            if (savedDraft) {
              const parsed = JSON.parse(savedDraft) as CvDetail;
              if (parsed?.content?.personalInfo) {
                hydratedCv =
                  initialCv?.templateId && initialCv.templateId !== SAMPLE_CV_DATA.templateId
                    ? { ...parsed, templateId: initialCv.templateId }
                    : parsed;
              }
            }
          }
          const savedVersions = localStorage.getItem(VERSIONS_STORAGE_KEY);
          if (savedVersions) {
            const parsedVers = JSON.parse(savedVersions) as CvVersionSnapshot[];
            if (Array.isArray(parsedVers)) {
              setVersions(parsedVers);
            }
          }
        } catch {
          // Ignore malformed local cache
        }
        setCv({ __op: 'hydrate', cv: hydratedCv });
      })();
    });
    return () => cancelAnimationFrame(raf);
  }, [documentId, initialCv]);

  const atsResult = useMemo(() => evaluateAtsCompliance(cv, targetJd), [cv, targetJd]);

  // Debounced autosave to localStorage + Workspace Cloud
  useEffect(() => {
    if (!hydrated || !dirty) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(cv));
      } catch {
        // Ignore storage quota errors
      }
      if (documentId) {
        void updateWorkspaceDocument(documentId, {
          title: cv.title,
          templateId: cv.templateId,
          atsScore: atsResult.score,
          designConfig: cv.designConfig,
          content: cv.content,
        });
      }
      setCv({ __op: 'markSaved' });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [cv, hydrated, dirty, documentId, atsResult.score]);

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
        try {
          localStorage.setItem(VERSIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota
        }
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
        paperSize: 'a4',
        fontSize: 10.5,
        lineHeight: 0.62,
        marginMm: 16,
        sidebarPosition: 'left',
        ...(prev.designConfig ?? {}),
        ...updates,
      },
    }));
  }, []);

  const resetDesignConfig = useCallback(() => {
    setCv((prev) => ({ ...prev, designConfig: undefined }));
  }, []);

  const importCvData = useCallback((nextCv: CvDetail) => setCv(nextCv), []);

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

  // ── Collection Mutators (Experience, Education, Projects, Certs, Profiles, Awards, Interests, Volunteer, Refs) ──

  const addExperience = useCallback(() => {
    setCv((prev) =>
      prependSectionItem(prev, 'experience', {
        id: crypto.randomUUID(),
        company: 'New Company',
        position: 'Role Title',
        location: '',
        startDate: '2023-01',
        endDate: null,
        isCurrentRole: true,
        hidden: false,
        highlights: ['Engineered scalable features using modern design patterns.'],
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
        degree: 'B.S. in Computer Science',
        field: 'Engineering',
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
        name: 'New Project',
        description: 'High-impact engineering initiative.',
        url: '',
        technologies: ['TypeScript', 'Rust'],
        hidden: false,
        highlights: ['Accomplished performance increase of 35% by implementing zero-copy parsing.'],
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

  // Skills match by either `id` or `name` for legacy JSON Resume compatibility
  const addSkill = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'skills', {
        id: crypto.randomUUID(),
        name: 'New Skill Group',
        category: 'Technical',
        proficiency: 'advanced',
        level: 4,
        keywords: ['Tool 1', 'Tool 2'],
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
          (item) => item.id !== nameOrId && item.name !== nameOrId
        ),
      },
    }));
  }, []);
  const toggleSkillVisibility = useCallback((nameOrId: string) => {
    setCv((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((item) =>
          item.id === nameOrId || item.name === nameOrId ? { ...item, hidden: !item.hidden } : item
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

  const addCertification = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'certifications', {
        id: crypto.randomUUID(),
        title: 'New Certification / Award',
        issuer: 'Issuing Organization',
        date: '2024',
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

  const addProfile = useCallback(() => {
    setCv((prev) =>
      appendSectionItem(prev, 'profiles', {
        id: crypto.randomUUID(),
        network: 'LinkedIn',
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
  const loadSampleCv = useCallback(() => setCv(SAMPLE_CV_DATA), []);
  const resetToBlankCv = useCallback(
    () => setCv({ ...BLANK_CV, id: crypto.randomUUID() }),
    []
  );

  return {
    documentId,
    cv,
    activeTab,
    setActiveTab,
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
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    versions,
    createVersionSnapshot,
    restoreVersionSnapshot,
    updateDesignConfig,
    resetDesignConfig,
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
