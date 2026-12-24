'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, ExternalLink, FileText, Link2, Mail, Pencil, Trash2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Sheet } from '@/components/sheet';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import { atsScoreStatus, jobStageStatus } from '@/lib/status-role';
import type { StoredDocumentSummary } from '@/lib/workspace-store';

import { safeJobUrl } from '../lib/board';
import styles from './application-details.module.css';
import { CompanyShape } from './company-shape';
import { StageChips } from './stage-chips';

interface DetailsContentProps {
  application: JobApplication;
  documents: StoredDocumentSummary[];
  onMove: (stage: JobStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export interface ApplicationDetailsProps extends DetailsContentProps {
  /** `panel` stands beside the board; `sheet` slides over it. */
  mode: 'panel' | 'sheet';
  /** For the sheet, which stays mounted while it slides out. A panel is mounted only when open. */
  isOpen: boolean;
  onClose: () => void;
}

export function ApplicationDetails({ mode, isOpen, onClose, ...content }: ApplicationDetailsProps) {
  const t = useTranslations('workspace.applications');
  const { application } = content;

  if (mode === 'panel') return <DetailsPanel {...content} onClose={onClose} />;

  return (
    <Sheet
      title={application.company}
      subtitle={subtitleOf(application)}
      leading={
        <span data-status={jobStageStatus(application.status)}>
          <CompanyShape application={application} size={60} />
        </span>
      }
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      closeLabel={t('close')}
    >
      <DetailsContent {...content} />
    </Sheet>
  );
}

function subtitleOf({ position, salaryRange }: JobApplication): string {
  return salaryRange ? `${position} · ${salaryRange}` : position;
}

function DetailsPanel({ onClose, ...content }: DetailsContentProps & { onClose: () => void }) {
  const t = useTranslations('workspace.applications');
  const { application } = content;
  const heading = useRef<HTMLHeadingElement>(null);

  // The panel is after the whole board in tab order, so opening it moves focus there.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <aside
      aria-label={application.company}
      className={styles.side}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) onClose();
      }}
    >
      <div className={styles.panel}>
        <div className={styles.header} data-status={jobStageStatus(application.status)}>
          <CompanyShape application={application} size={60} />
          <div className={styles.titles}>
            <h2 ref={heading} tabIndex={-1} className={styles.title}>
              {application.company}
            </h2>
            <p className={styles.subtitle}>{subtitleOf(application)}</p>
          </div>
          <IconButton aria-label={t('close')} onPress={onClose}>
            <X />
          </IconButton>
        </div>
        <DetailsContent {...content} />
      </div>
    </aside>
  );
}

function DetailsContent({ application, documents, onMove, onEdit, onDelete }: DetailsContentProps) {
  const t = useTranslations('workspace.applications');
  const { status, resumeId, coverLetterId, jobUrl, notes } = application;
  const link = safeJobUrl(jobUrl);

  return (
    <div className={styles.content}>
      <Section title={t('thStage')}>
        <StageChips aria-label={t('thStage')} value={status} onChange={onMove} />
      </Section>

      {resumeId || coverLetterId || jobUrl ? (
        <Section title={t('attachments')}>
          <ul className={styles.list}>
            {resumeId ? (
              <li>
                <AttachedResume id={resumeId} document={documents.find((item) => item.id === resumeId)} />
              </li>
            ) : null}
            {coverLetterId ? (
              <li>
                <Link href={`/cover-letter-builder?id=${encodeURIComponent(coverLetterId)}`} className={styles.row}>
                  <Mail aria-hidden="true" />
                  <span className={styles.rowText}>
                    {documents.find((item) => item.id === coverLetterId)?.title || t('fieldCoverLetter')}
                  </span>
                  <ChevronRight aria-hidden="true" />
                </Link>
              </li>
            ) : null}
            {jobUrl ? (
              <li>
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className={styles.row}>
                    <ExternalLink aria-hidden="true" />
                    <span className={styles.rowText}>{t('openJobPosting')}</span>
                    <ChevronRight aria-hidden="true" />
                  </a>
                ) : (
                  // Not a web address that is safe to follow: shown as it was typed.
                  <div className={styles.row}>
                    <Link2 aria-hidden="true" />
                    <span className={styles.rowText}>{jobUrl}</span>
                  </div>
                )}
              </li>
            ) : null}
          </ul>
        </Section>
      ) : null}

      {notes ? (
        <Section title={t('fieldNotes')}>
          <p className={styles.notes} data-status={jobStageStatus(status)}>
            {notes}
          </p>
        </Section>
      ) : null}

      <div className={styles.actions}>
        <IconButton aria-label={t('deleteOf', { company: application.company })} onPress={onDelete}>
          <Trash2 />
        </IconButton>
        <Button variant="tonal" icon={<Pencil />} onPress={onEdit}>
          {t('edit')}
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {children}
    </section>
  );
}

/** Without its document (in the trash, or not loaded) the link has a general name. */
function AttachedResume({ id, document }: { id: string; document: StoredDocumentSummary | undefined }) {
  const t = useTranslations('workspace.applications');
  const score = document?.atsScore ?? null;

  return (
    <Link href={`/cv-builder?id=${encodeURIComponent(id)}`} className={styles.row}>
      <FileText aria-hidden="true" />
      <span className={styles.rowText}>{document?.title || t('fieldResume')}</span>
      {document ? (
        <Badge status={atsScoreStatus(score)} className={styles.score}>
          {score === null ? t('notScored') : t('atsScore', { score })}
        </Badge>
      ) : (
        <ChevronRight aria-hidden="true" />
      )}
    </Link>
  );
}
