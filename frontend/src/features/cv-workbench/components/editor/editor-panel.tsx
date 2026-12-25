'use client';

import { useEffect, useLayoutEffect, useRef, type ComponentType } from 'react';
import { Lightbulb, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { RichTooltip } from '@/components/tooltip';
import { getIndustryCopy } from '@/lib/resume-presets';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { useFluencyLevels } from '../../hooks/use-fluency-levels';
import { getEntryRows, rowAfterRemoval, type EntryRow } from '../../lib/entry-rows';
import { AwardsForm } from './awards-form';
import { BasicsForm } from './basics-form';
import { CertificationsForm } from './certifications-form';
import { EditorEntryList } from './editor-entry-list';
import { EditorSectionList } from './editor-section-list';
import { EducationForm } from './education-form';
import { ExperienceForm } from './experience-form';
import type { EntryFormProps } from './form-types';
import { InterestsForm } from './interests-form';
import { LanguagesForm } from './languages-form';
import { PanelHeader } from './panel-header';
import { ProjectsForm } from './projects-form';
import { ReferencesForm } from './references-form';
import { entryActions, useSections, type BodySectionId } from './section-meta';
import { SkillStyleSelect } from './skill-style-select';
import { SkillsForm } from './skills-form';
import { useEntryRemoval } from './use-entry-removal';
import { useOpenEntries } from './use-open-entries';
import { useRevealSelection } from './use-reveal-selection';
import { VolunteerForm } from './volunteer-form';
import styles from './editor-panel.module.css';

interface EditorPanelProps {
  builder: UseCvBuilderReturn;
}

const FORMS: Record<BodySectionId, ComponentType<EntryFormProps>> = {
  experience: ExperienceForm,
  education: EducationForm,
  skills: SkillsForm,
  projects: ProjectsForm,
  languages: LanguagesForm,
  awards: AwardsForm,
  certifications: CertificationsForm,
  interests: InterestsForm,
  volunteer: VolunteerForm,
  references: ReferencesForm,
};

type View = 'overview' | 'basics' | BodySectionId;

/** The "Soạn" tool: the CV's sections, then the entries of one, each with its form. */
export function EditorPanel({ builder }: EditorPanelProps) {
  const { cv, selection, setSelection } = builder;
  const locale = useLocale();
  const t = useTranslations('workbench.sections');
  const tBasics = useTranslations('workbench.basics');
  const levels = useFluencyLevels();
  const sections = useSections(builder);
  const openEntries = useOpenEntries(builder);
  const removeEntry = useEntryRemoval(builder);

  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** What the next view focuses; `null` when it did not open from this panel. */
  const focusNext = useRef<'title' | { section: string } | null>(null);
  /** The entries there were when "add" was pressed: the one that is not among them is new. */
  const adding = useRef<{ sectionId: BodySectionId; known: Set<string> } | null>(null);
  /** The place of the entry being deleted, and the CV that still has it. */
  const removing = useRef<{ sectionId: BodySectionId; index: number; before: typeof cv } | null>(null);

  const view: View = !selection
    ? 'overview'
    : selection.kind === 'header' || selection.sectionId === 'profiles'
      ? 'basics'
      : selection.sectionId;

  useLayoutEffect(() => {
    // The editor's frame scrolls the panel, and keeps its place when only the view changes.
    rootRef.current?.parentElement?.scrollTo(0, 0);
    const target = focusNext.current;
    focusNext.current = null;
    if (target === 'title') titleRef.current?.focus();
    else if (target) {
      const row = rootRef.current?.querySelector(`[data-section-id="${target.section}"]`);
      (row?.querySelector<HTMLElement>('[data-row-main]') ?? (row as HTMLElement | null))?.focus();
    }
  }, [view]);

  useRevealSelection(rootRef, builder);

  const levelOf = (fluency: string) => levels.find(({ id }) => id === fluency)?.label ?? '';
  const rowsOf = (id: BodySectionId) => getEntryRows(cv.content, id, { locale, present: t('present'), levelOf });

  const focusCard = (id: string | undefined) => {
    const card = id ? rootRef.current?.querySelector(`[data-entry-id="${CSS.escape(id)}"]`) : null;
    (card?.querySelector<HTMLElement>('[data-entry-toggle]') ?? titleRef.current)?.focus();
  };

  useEffect(() => {
    const { current } = adding;
    if (!current) return;
    const added = rowsOf(current.sectionId).find((row) => !current.known.has(row.id));
    if (!added) return;
    adding.current = null;
    openEntries.focus(current.sectionId, added.id);
    focusCard(added.id);
  });

  // The menu it was deleted from has closed in the same commit, and gives the focus back to its
  // button only when nothing else has it.
  useEffect(() => {
    const { current } = removing;
    if (!current || cv === current.before) return;
    removing.current = null;
    focusCard(rowAfterRemoval(rowsOf(current.sectionId), current.index)?.id);
  });

  const openView = (next: 'basics' | BodySectionId) => {
    focusNext.current = 'title';
    setSelection(next === 'basics' ? { kind: 'header' } : { kind: 'section', sectionId: next });
  };

  const goBack = () => {
    focusNext.current = { section: view };
    openEntries.closeAll();
    setSelection(null);
  };

  const add = (id: BodySectionId) => {
    adding.current = { sectionId: id, known: new Set(rowsOf(id).map((row) => row.id)) };
    entryActions(builder, id).add();
  };

  const remove = (id: BodySectionId, index: number, entry: EntryRow) => {
    if (openEntries.isOpen(entry.id)) openEntries.toggle(id, entry.id);
    const isRemoved = removeEntry(id, entry.id, entry.title || t('drillUntitled'));
    if (isRemoved) removing.current = { sectionId: id, index, before: cv };
  };

  const renderView = () => {
    if (view === 'overview') {
      return (
        <EditorSectionList
          builder={builder}
          sections={sections}
          onOpenBasics={() => openView('basics')}
          onOpen={openView}
          onAdd={(id) => {
            openView(id);
            add(id);
          }}
        />
      );
    }

    if (view === 'basics') {
      return (
        <>
          <PanelHeader
            title={t('basics')}
            titleRef={titleRef}
            backLabel={t('drillBack')}
            onBack={goBack}
            trailing={
              <RichTooltip
                icon={<Lightbulb />}
                triggerLabel={tBasics('atsTipTitle')}
                title={tBasics('atsTipTitle')}
                content={getIndustryCopy(cv.designConfig?.industry, locale).atsTipBody}
              />
            }
          />
          <BasicsForm builder={builder} focusProfiles={selection?.kind !== 'header'} />
        </>
      );
    }

    const section = sections.find((item) => item.id === view);
    if (!section) return null;
    const entries = rowsOf(view);
    const Form = FORMS[view];
    return (
      <>
        <PanelHeader
          title={section.label}
          titleRef={titleRef}
          backLabel={t('drillBack')}
          onBack={goBack}
          trailing={
            entries.length > 0 ? (
              <Button variant="tonal" icon={<Plus />} aria-label={section.addLabel} onPress={() => add(view)}>
                {t('add')}
              </Button>
            ) : null
          }
        />
        {view === 'skills' ? <SkillStyleSelect builder={builder} /> : null}
        {entries.length > 0 ? (
          <EditorEntryList
            // One list per section, so that a drag never carries over.
            key={view}
            builder={builder}
            sectionId={view}
            entries={entries}
            openEntries={openEntries}
            untitledLabel={t('drillUntitled')}
            onRemove={(entry) => remove(view, entries.indexOf(entry), entry)}
            renderForm={(entryId) => <Form builder={builder} entryId={entryId} />}
          />
        ) : (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true">
              {section.icon}
            </span>
            <p className={styles.emptyTitle}>{t('empty')}</p>
            <p>{section.description}</p>
            <Button icon={<Plus />} onPress={() => add(view)}>
              {section.addLabel}
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <div ref={rootRef} className={styles.panel} data-editor-panel="">
      {renderView()}
    </div>
  );
}
