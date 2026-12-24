'use client';

import { useEffect, useLayoutEffect, useRef, type ComponentType } from 'react';
import { Lightbulb, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { RichTooltip } from '@/components/tooltip';
import { getIndustryCopy } from '@/lib/resume-presets';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { getEntryRows, type EntryRow } from '../../lib/entry-rows';
import { AwardsForm } from './awards-form';
import { BasicsForm } from './basics-form';
import { CertificationsForm } from './certifications-form';
import { EditorEntryList } from './editor-entry-list';
import { EditorSectionList } from './editor-section-list';
import { EducationForm } from './education-form';
import { ExperienceForm } from './experience-form';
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

const FORMS: Record<BodySectionId, ComponentType<{ builder: UseCvBuilderReturn; embedded: true; entryId: string }>> = {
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
  const sections = useSections(builder);
  const openEntries = useOpenEntries(builder);
  const removeEntry = useEntryRemoval(builder);

  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** What the next view focuses; `null` when it did not open from this panel. */
  const focusNext = useRef<'title' | { section: string } | null>(null);
  /** The entries there were when "add" was pressed: the one that is not among them is new. */
  const adding = useRef<{ sectionId: BodySectionId; known: Set<string> } | null>(null);
  /** The entry being deleted, and the one that gets the focus once it has left the list. */
  const removing = useRef<{ sectionId: BodySectionId; id: string; neighbourId?: string } | null>(null);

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

  const rowsOf = (id: BodySectionId) => getEntryRows(cv.content, id, { locale, present: t('present') });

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

  // Its menu leaves the page in the same commit, so it no longer holds the focus or gives it back.
  useEffect(() => {
    const { current } = removing;
    if (!current || rowsOf(current.sectionId).some((row) => row.id === current.id)) return;
    removing.current = null;
    focusCard(current.neighbourId);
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

  const remove = (id: BodySectionId, entries: EntryRow[], entry: EntryRow) => {
    const index = entries.indexOf(entry);
    const neighbour = entries[index + 1] ?? entries[index - 1];
    if (openEntries.isOpen(entry.id)) openEntries.toggle(id, entry.id);
    removing.current = { sectionId: id, id: entry.id, neighbourId: neighbour?.id };
    removeEntry(id, entry.id, entry.title || t('drillUntitled'));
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
          <BasicsForm builder={builder} embedded focusProfiles={selection?.kind !== 'header'} />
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
            onRemove={(entry) => remove(view, entries, entry)}
            renderForm={(entryId) => <Form builder={builder} embedded entryId={entryId} />}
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
    <div ref={rootRef} className={styles.panel}>
      {renderView()}
    </div>
  );
}
