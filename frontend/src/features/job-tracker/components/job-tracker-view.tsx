'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Download,
  Upload,
  ExternalLink,
  Trash2,
  Pencil,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { PillTabs } from '@/components/pill-tabs';
import { useShallowQueryParam } from '@/lib/url-state';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import {
  type StoredDocumentRecord,
  fetchJobApplications,
  createJobApplication,
  updateJobApplicationItem,
  deleteJobApplicationItem,
  fetchWorkspaceDocuments,
} from '@/lib/workspace-store';
import styles from './job-tracker-view.module.css';

const COLUMNS: { id: JobStatus; label: string }[] = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interviewing', label: 'Interviewing' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
];

const TRACKER_VIEWS = ['kanban', 'table'] as const;

export function JobTrackerView() {
  const [items, setItems] = useState<JobApplication[]>([]);
  const [docs, setDocs] = useState<StoredDocumentRecord[]>([]);
  const [view, setView] = useShallowQueryParam('view', {
    defaultValue: 'kanban',
    allowedValues: TRACKER_VIEWS,
  });
  const [search, setSearch] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JobApplication | null>(null);
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [status, setStatus] = useState<JobStatus>('saved');
  const [salaryRange, setSalaryRange] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [resumeId, setResumeId] = useState('');
  const [coverLetterId, setCoverLetterId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void (async () => {
        const [apps, workspaceDocs] = await Promise.all([
          fetchJobApplications(),
          fetchWorkspaceDocuments(false),
        ]);
        setItems(apps);
        setDocs(workspaceDocs);
      })();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const openCreateModal = () => {
    setEditing(null);
    setCompany('');
    setPosition('');
    setStatus('saved');
    setSalaryRange('');
    setJobUrl('');
    setResumeId('');
    setCoverLetterId('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (app: JobApplication) => {
    setEditing(app);
    setCompany(app.company);
    setPosition(app.position);
    setStatus(app.status);
    setSalaryRange(app.salaryRange || '');
    setJobUrl(app.jobUrl || '');
    setResumeId(app.resumeId || '');
    setCoverLetterId(app.coverLetterId || '');
    setNotes(app.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !position.trim()) return;

    if (editing) {
      const updated = await updateJobApplicationItem(editing.id, {
        company: company.trim(),
        position: position.trim(),
        status,
        salaryRange: salaryRange.trim() || null,
        jobUrl: jobUrl.trim() || null,
        resumeId: resumeId || null,
        coverLetterId: coverLetterId || null,
        notes: notes.trim() || null,
      });
      if (updated) {
        setItems((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      }
    } else {
      const created = await createJobApplication({
        company: company.trim(),
        position: position.trim(),
        status,
        salaryRange: salaryRange.trim() || null,
        jobUrl: jobUrl.trim() || null,
        resumeId: resumeId || null,
        coverLetterId: coverLetterId || null,
        notes: notes.trim() || null,
        jobDescription: null,
        appliedAt: status !== 'saved' ? new Date().toISOString() : null,
        followUpAt: null,
      });
      setItems((prev) => [created, ...prev]);
    }
    setModalOpen(false);
  };

  const handleMoveStatus = async (id: string, nextStatus: JobStatus) => {
    setItems((prev) => prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)));
    await updateJobApplicationItem(id, { status: nextStatus });
  };

  const handleDelete = async (id: string) => {
    setItems((prev) => prev.filter((a) => a.id !== id));
    await deleteJobApplicationItem(id);
  };

  const handleExportCsv = () => {
    const header = ['Company', 'Position', 'Status', 'SalaryRange', 'JobURL', 'Notes'];
    const rows = items.map((a) =>
      [a.company, a.position, a.status, a.salaryRange || '', a.jobUrl || '', a.notes || '']
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ezcv-job-applications.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;

    const added: JobApplication[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i]
        .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
        .map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
      if (!cols[0] || !cols[1]) continue;
      const st = COLUMNS.some((c) => c.id === cols[2]) ? (cols[2] as JobStatus) : 'saved';
      const created = await createJobApplication({
        company: cols[0],
        position: cols[1],
        status: st,
        salaryRange: cols[3] || null,
        jobUrl: cols[4] || null,
        notes: cols[5] || null,
        resumeId: null,
        coverLetterId: null,
        jobDescription: null,
        appliedAt: null,
        followUpAt: null,
      });
      added.push(created);
    }
    if (added.length > 0) {
      setItems((prev) => [...added, ...prev]);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (a) =>
        a.company.toLowerCase().includes(q) ||
        a.position.toLowerCase().includes(q) ||
        (a.notes || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>Job Application Tracker</h1>
          <p className={styles.heroSub}>
            Track every application stage, link tailored resumes & cover letters, and export/import CSV pipelines.
          </p>
        </div>

        <div className={styles.actionsRow}>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={handleImportCsv}
          />
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => csvInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>Import CSV</span>
          </button>
          <button type="button" className="btn btn--secondary" onClick={handleExportCsv}>
            <Download size={13} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn btn--primary" onClick={openCreateModal}>
            <Plus size={15} />
            <span>Add Application</span>
          </button>
        </div>
      </header>

      <section className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Total Opportunities</span>
          <span className={styles.statVal}>{items.length}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Applied</span>
          <span className={styles.statVal}>
            {items.filter((a) => a.status === 'applied').length}
          </span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Interviewing</span>
          <span className={styles.statVal}>
            {items.filter((a) => a.status === 'interviewing').length}
          </span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Offers Received</span>
          <span className={styles.statVal}>
            {items.filter((a) => a.status === 'offer').length}
          </span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <PillTabs
          items={[
            { id: 'kanban', label: 'Kanban Board' },
            { id: 'table', label: 'Table View' },
          ]}
          value={view}
          onChange={setView}
          ariaLabel="Tracker view mode"
        />

        <label className={styles.searchWrap}>
          <Search size={14} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Filter company, role, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      {view === 'kanban' ? (
        <div className={styles.kanban}>
          {COLUMNS.map((col, colIdx) => {
            const colItems = filtered.filter((a) => a.status === col.id);
            return (
              <div
                key={col.id}
                className={styles.column}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggingId) {
                    void handleMoveStatus(draggingId, col.id);
                    setDraggingId(null);
                  }
                }}
              >
                <div className={styles.colHeader}>
                  <span>{col.label}</span>
                  <span className={styles.colCount}>{colItems.length}</span>
                </div>

                {colItems.map((app) => (
                  <article
                    key={app.id}
                    className={`${styles.jobCard} prism-rim`}
                    draggable
                    onDragStart={() => setDraggingId(app.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div className={styles.company}>{app.company}</div>
                        <div className={styles.position}>{app.position}</div>
                      </div>
                      {app.jobUrl && (
                        <a
                          href={app.jobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--text-tertiary)' }}
                          title="Open Job Posting"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>

                    <div className={styles.metaRow}>
                      {app.salaryRange && <span>{app.salaryRange}</span>}
                      {app.resumeId && (
                        <Link href={`/cv-builder?id=${app.resumeId}`} style={{ color: 'var(--text-primary)' }}>
                          · CV Linked
                        </Link>
                      )}
                    </div>

                    {app.notes && (
                      <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                        {app.notes}
                      </div>
                    )}

                    <div className={styles.stagePills}>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {colIdx > 0 && (
                          <button
                            type="button"
                            className={styles.miniPill}
                            onClick={() => handleMoveStatus(app.id, COLUMNS[colIdx - 1].id)}
                            title={`Move to ${COLUMNS[colIdx - 1].label}`}
                          >
                            <ChevronLeft size={11} />
                          </button>
                        )}
                        {colIdx < COLUMNS.length - 1 && (
                          <button
                            type="button"
                            className={styles.miniPill}
                            onClick={() => handleMoveStatus(app.id, COLUMNS[colIdx + 1].id)}
                            title={`Move to ${COLUMNS[colIdx + 1].label}`}
                          >
                            <ChevronRight size={11} />
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          className={styles.miniPill}
                          onClick={() => openEditModal(app)}
                          title="Edit"
                        >
                          <Pencil size={10} />
                        </button>
                        <button
                          type="button"
                          className={styles.miniPill}
                          onClick={() => handleDelete(app.id)}
                          title="Delete"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Company</th>
                <th>Position</th>
                <th>Stage</th>
                <th>Salary</th>
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((app) => (
                <tr key={app.id}>
                  <td style={{ fontWeight: 700 }}>{app.company}</td>
                  <td>{app.position}</td>
                  <td>
                    <select
                      className={styles.input}
                      style={{ width: 'auto', padding: '4px 10px', fontSize: '12px' }}
                      value={app.status}
                      onChange={(e) => handleMoveStatus(app.id, e.target.value as JobStatus)}
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{app.salaryRange || '—'}</td>
                  <td style={{ color: 'var(--text-secondary)', maxWidth: 280 }}>
                    {app.notes || '—'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className={styles.miniPill}
                        onClick={() => openEditModal(app)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.miniPill}
                        onClick={() => handleDelete(app.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            className={styles.modalCard}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <h3 style={{ margin: 0 }}>
              {editing ? 'Edit Job Application' : 'Add Job Application'}
            </h3>

            <div className={styles.formGrid}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Company *</label>
                <input
                  className={styles.input}
                  required
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Stripe"
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Position *</label>
                <input
                  className={styles.input}
                  required
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="e.g. Backend Engineer"
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Stage</label>
                <select
                  className={styles.input}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as JobStatus)}
                >
                  {COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Salary Range</label>
                <input
                  className={styles.input}
                  value={salaryRange}
                  onChange={(e) => setSalaryRange(e.target.value)}
                  placeholder="$160k – $200k"
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Job Posting URL</label>
              <input
                className={styles.input}
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className={styles.formGrid}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Linked Resume</label>
                <select
                  className={styles.input}
                  value={resumeId}
                  onChange={(e) => setResumeId(e.target.value)}
                >
                  <option value="">None</option>
                  {docs
                    .filter((d) => d.docType === 'resume')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Linked Cover Letter</label>
                <select
                  className={styles.input}
                  value={coverLetterId}
                  onChange={(e) => setCoverLetterId(e.target.value)}
                >
                  <option value="">None</option>
                  {docs
                    .filter((d) => d.docType === 'cover_letter')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Notes / Next Steps</label>
              <textarea
                className={styles.textarea}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Recruiter contact, interview date, key prep topics..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                Save Application
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
