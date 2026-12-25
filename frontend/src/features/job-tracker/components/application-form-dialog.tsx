'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog, DiscardDialog } from '@/components/dialog';
import { Select, type SelectItem } from '@/components/select';
import { TextField } from '@/components/text-field';
import type { JobApplication } from '@/contracts/job-tracker.contract';
import type { StoredDocumentSummary } from '@/lib/workspace-store';

import type { SaveError } from '../hooks/use-applications';
import { useStageLabels } from '../hooks/use-stage-labels';
import { JOB_STAGES } from '../lib/board';
import { MAX_NAME, MAX_SALARY, toFormValues, type ApplicationFormValues } from '../lib/form-values';
import styles from './application-form-dialog.module.css';

const NO_DOCUMENT = 'none';

export interface ApplicationFormDialogProps {
  /** The application to edit; null adds a new one. */
  application: JobApplication | null;
  documents: StoredDocumentSummary[];
  isOpen: boolean;
  onClose: () => void;
  /** Resolves to why it was not saved; the form then stays open with what was typed. */
  onSave: (values: ApplicationFormValues) => Promise<SaveError>;
}

/** Give it a new `key` each time it opens, so that it starts from the application's values. */
export function ApplicationFormDialog({ application, documents, isOpen, onClose, onSave }: ApplicationFormDialogProps) {
  const t = useTranslations('workspace.applications');
  const stageLabels = useStageLabels();
  const formId = useId();
  const [initial] = useState(() => toFormValues(application));
  const [values, setValues] = useState(initial);
  const [isAsking, setAsking] = useState(false);
  const [wasSubmitted, setSubmitted] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError>(null);
  /** Set at once, unlike state: a double press must not save twice. */
  const isBusy = useRef(false);
  const company = useRef<HTMLInputElement>(null);
  const position = useRef<HTMLInputElement>(null);

  const set = <K extends keyof ApplicationFormValues>(key: K) => (value: ApplicationFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy.current) return;
    setSubmitted(true);
    setError(null);
    if (!values.company.trim()) return company.current?.focus();
    if (!values.position.trim()) return position.current?.focus();

    isBusy.current = true;
    setSaving(true);
    const failure = await onSave(values);
    isBusy.current = false;
    setSaving(false);
    if (failure) setError(failure);
    else onClose();
  };

  const isChanged = JSON.stringify(values) !== JSON.stringify(initial);

  return (
    <>
      <Dialog
        title={application ? t('modalEditTitle') : t('modalNewTitle')}
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (open || isBusy.current) return;
          if (isChanged) setAsking(true);
          else onClose();
        }}
        // A slip outside the dialog must not throw away what was typed.
        isDismissable={false}
        closesOnBack
        fullScreenOnMobile
        size="l"
        closeLabel={t('close')}
        actions={
          <>
            <Button variant="text" onPress={onClose} isDisabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form={formId} isLoading={isSaving}>
              {application ? t('saveChanges') : t('addBtn')}
            </Button>
          </>
        }
      >
        <form id={formId} className={styles.form} onSubmit={submit} noValidate>
          <TextField
            inputRef={(node) => {
              company.current = node as HTMLInputElement | null;
            }}
            label={t('fieldCompany')}
            placeholder={t('placeholderCompany')}
            value={values.company}
            onChange={set('company')}
            maxLength={MAX_NAME}
            isRequired
            autoFocus
            errorMessage={wasSubmitted && !values.company.trim() ? t('companyRequired') : undefined}
          />
          <TextField
            inputRef={(node) => {
              position.current = node as HTMLInputElement | null;
            }}
            label={t('fieldPosition')}
            placeholder={t('placeholderPosition')}
            value={values.position}
            onChange={set('position')}
            maxLength={MAX_NAME}
            isRequired
            errorMessage={wasSubmitted && !values.position.trim() ? t('positionRequired') : undefined}
          />
          <Select
            label={t('fieldStage')}
            placeholder={t('fieldStage')}
            items={JOB_STAGES.map((stage) => ({ id: stage, label: stageLabels[stage] }))}
            selectedKey={values.status}
            onSelectionChange={set('status')}
          />
          <TextField
            label={t('fieldSalary')}
            placeholder={t('placeholderSalary')}
            value={values.salaryRange}
            onChange={set('salaryRange')}
            maxLength={MAX_SALARY}
          />
          <TextField
            className={styles.wide}
            type="url"
            label={t('fieldJobUrl')}
            placeholder="https://…"
            value={values.jobUrl}
            onChange={set('jobUrl')}
          />
          <DocumentSelect
            label={t('fieldResume')}
            docType="resume"
            documents={documents}
            value={values.resumeId}
            onChange={set('resumeId')}
          />
          <DocumentSelect
            label={t('fieldCoverLetter')}
            docType="cover_letter"
            documents={documents}
            value={values.coverLetterId}
            onChange={set('coverLetterId')}
          />
          <TextField
            className={styles.wide}
            multiline
            rows={4}
            label={t('fieldNotes')}
            placeholder={t('placeholderNotes')}
            value={values.notes}
            onChange={set('notes')}
          />
          <p role="alert" className={styles.error}>
            {error}
          </p>
        </form>
      </Dialog>
      <DiscardDialog isOpen={isOpen && isAsking} onKeep={() => setAsking(false)} onDiscard={onClose} />
    </>
  );
}

function DocumentSelect({
  label,
  docType,
  documents,
  value,
  onChange,
}: {
  label: string;
  docType: StoredDocumentSummary['docType'];
  documents: StoredDocumentSummary[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const t = useTranslations('workspace.applications');
  const items: Array<SelectItem<string>> = [
    { id: NO_DOCUMENT, label: t('none') },
    ...documents.filter((item) => item.docType === docType).map((item) => ({ id: item.id, label: item.title })),
  ];
  // Attached, but in the trash or not loaded: it stays chosen until the person changes it.
  if (value && !items.some((item) => item.id === value)) items.push({ id: value, label });

  return (
    <Select
      label={label}
      placeholder={t('none')}
      items={items}
      selectedKey={value ?? NO_DOCUMENT}
      onSelectionChange={(id) => onChange(id === NO_DOCUMENT ? null : id)}
    />
  );
}
