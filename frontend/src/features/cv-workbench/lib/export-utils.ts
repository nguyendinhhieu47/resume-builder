import type { CvDetail } from '@/contracts/cv.contract';
import {
  generateResumePdfBlob,
  type ResumePdfLabels,
} from '@/lib/pdf-engine/resume-pdf-document';

function safeSlug(cv: CvDetail): string {
  const raw = cv.content.personalInfo.fullName || cv.title || 'resume';
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'resume';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export type PdfCompileLabels = ResumePdfLabels;

/**
 * Generates (or reuses the live-preview cached) vector PDF Blob 100% on the Frontend
 * via `@formepdf/core` WASM and triggers instant download — 100% identical to the Preview!
 */
export async function downloadTypstPdf(
  cv: CvDetail,
  labels?: PdfCompileLabels
): Promise<void> {
  const pdfBlob = await generateResumePdfBlob(cv, labels);
  triggerBlobDownload(pdfBlob, `${safeSlug(cv)}.pdf`);
}

export function exportCvJson(cv: CvDetail): void {
  const blob = new Blob([JSON.stringify(cv, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.json`);
}

export function exportCvMarkdown(cv: CvDetail): void {
  const { personalInfo, experience, education, skills, projects, certifications } = cv.content;
  const lines: string[] = [];

  lines.push(`# ${personalInfo.fullName || 'Untitled Candidate'}`);
  if (personalInfo.title) lines.push(`**${personalInfo.title}**`);

  const contacts = [
    personalInfo.email,
    personalInfo.phone,
    personalInfo.location,
    personalInfo.website,
    personalInfo.linkedin,
    personalInfo.github,
  ].filter(Boolean);
  if (contacts.length > 0) lines.push(contacts.join(' · '));
  lines.push('');

  if (personalInfo.summary) {
    lines.push('## Summary', personalInfo.summary, '');
  }

  const visExp = (experience || []).filter((e) => !e.hidden);
  if (visExp.length > 0) {
    lines.push('## Experience');
    for (const exp of visExp) {
      const end = exp.isCurrentRole ? 'Present' : exp.endDate || 'Present';
      lines.push(`### ${exp.position} — ${exp.company} (${exp.startDate} – ${end})`);
      for (const h of exp.highlights || []) {
        if (h) lines.push(`- ${h}`);
      }
      lines.push('');
    }
  }

  const visProj = (projects || []).filter((p) => !p.hidden);
  if (visProj.length > 0) {
    lines.push('## Projects');
    for (const prj of visProj) {
      lines.push(`### ${prj.name}`);
      if (prj.description) lines.push(prj.description);
      for (const h of prj.highlights || []) {
        if (h) lines.push(`- ${h}`);
      }
      lines.push('');
    }
  }

  const visEdu = (education || []).filter((e) => !e.hidden);
  if (visEdu.length > 0) {
    lines.push('## Education');
    for (const edu of visEdu) {
      lines.push(`### ${edu.institution} — ${edu.degree} ${edu.field ? `in ${edu.field}` : ''}`);
      lines.push(`${edu.startDate} – ${edu.endDate || 'Present'}`);
      lines.push('');
    }
  }

  const visSkills = (skills || []).filter((s) => !s.hidden);
  if (visSkills.length > 0) {
    lines.push('## Skills');
    for (const sk of visSkills) {
      lines.push(`- **${sk.name}**: ${(sk.keywords || []).join(', ')}`);
    }
    lines.push('');
  }

  const visCerts = (certifications || []).filter((c) => !c.hidden);
  if (visCerts.length > 0) {
    lines.push('## Certifications');
    for (const c of visCerts) {
      lines.push(`- **${c.title}** — ${c.issuer} (${c.date})`);
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.md`);
}

export function exportCvWordDoc(cv: CvDetail): void {
  const { personalInfo, experience, education, skills, projects } = cv.content;
  const esc = (s?: string | null) =>
    (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(personalInfo.fullName)}</title>
  <style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111;line-height:1.4}h1{margin:0;font-size:20pt}h2{font-size:12pt;border-bottom:1px solid #333;padding-bottom:2px;margin-top:14px;text-transform:uppercase}ul{margin:4px 0 10px 18px}</style>
  </head><body>
  <h1>${esc(personalInfo.fullName)}</h1>
  <div><strong>${esc(personalInfo.title)}</strong></div>
  <div>${[personalInfo.email, personalInfo.phone, personalInfo.location].filter(Boolean).map(esc).join(' | ')}</div>
  ${personalInfo.summary ? `<h2>Summary</h2><p>${esc(personalInfo.summary)}</p>` : ''}
  ${
    experience?.filter((e) => !e.hidden).length
      ? `<h2>Experience</h2>` +
        experience
          .filter((e) => !e.hidden)
          .map(
            (e) =>
              `<div><strong>${esc(e.position)}</strong> — ${esc(e.company)} (${esc(e.startDate)} – ${
                e.isCurrentRole ? 'Present' : esc(e.endDate)
              })<ul>${(e.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>`
          )
          .join('')
      : ''
  }
  ${
    projects?.filter((p) => !p.hidden).length
      ? `<h2>Projects</h2>` +
        projects
          .filter((p) => !p.hidden)
          .map(
            (p) =>
              `<div><strong>${esc(p.name)}</strong><p>${esc(p.description)}</p><ul>${(p.highlights || [])
                .map((h) => `<li>${esc(h)}</li>`)
                .join('')}</ul></div>`
          )
          .join('')
      : ''
  }
  ${
    education?.filter((e) => !e.hidden).length
      ? `<h2>Education</h2>` +
        education
          .filter((e) => !e.hidden)
          .map((e) => `<div><strong>${esc(e.institution)}</strong> — ${esc(e.degree)} ${esc(e.field)}</div>`)
          .join('')
      : ''
  }
  ${
    skills?.filter((s) => !s.hidden).length
      ? `<h2>Skills</h2><ul>` +
        skills
          .filter((s) => !s.hidden)
          .map((s) => `<li><strong>${esc(s.name)}:</strong> ${(s.keywords || []).map(esc).join(', ')}</li>`)
          .join('') +
        `</ul>`
      : ''
  }
  </body></html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.doc`);
}

/**
 * Parses either native EzCV JSON or JSON Resume format into a CvDetail object.
 */
export function parseImportedJsonToCv(rawText: string, currentCv: CvDetail): CvDetail {
  const parsed = JSON.parse(rawText);

  // Native EzCV format
  if (parsed && typeof parsed === 'object' && parsed.content && parsed.content.personalInfo) {
    return {
      ...currentCv,
      ...parsed,
      id: parsed.id || currentCv.id,
      updatedAt: new Date().toISOString(),
    };
  }

  // Standard JSON Resume format (basics, work, education, skills, projects)
  if (parsed && typeof parsed === 'object' && parsed.basics) {
    const b = parsed.basics;
    return {
      ...currentCv,
      title: b.name ? `${b.name} Resume` : currentCv.title,
      updatedAt: new Date().toISOString(),
      content: {
        ...currentCv.content,
        personalInfo: {
          fullName: b.name || '',
          title: b.label || '',
          email: b.email || 'candidate@example.com',
          phone: b.phone || '',
          location: b.location?.city || b.location?.region || '',
          website: b.url || '',
          linkedin: '',
          github: '',
          summary: b.summary || '',
        },
        experience: Array.isArray(parsed.work)
          ? parsed.work.map((w: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              company: String(w.name || w.company || ''),
              position: String(w.position || ''),
              location: String(w.location || ''),
              startDate: String(w.startDate || ''),
              endDate: w.endDate ? String(w.endDate) : null,
              isCurrentRole: !w.endDate,
              highlights: Array.isArray(w.highlights) ? w.highlights.map(String) : [],
              hidden: false,
            }))
          : [],
        education: Array.isArray(parsed.education)
          ? parsed.education.map((e: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              institution: String(e.institution || ''),
              degree: String(e.studyType || ''),
              field: String(e.area || ''),
              startDate: String(e.startDate || ''),
              endDate: e.endDate ? String(e.endDate) : null,
              gpa: e.score ? String(e.score) : undefined,
              highlights: [],
              hidden: false,
            }))
          : [],
        skills: Array.isArray(parsed.skills)
          ? parsed.skills.map((s: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              name: String(s.name || ''),
              category: 'General',
              keywords: Array.isArray(s.keywords) ? s.keywords.map(String) : [],
              hidden: false,
            }))
          : [],
        projects: Array.isArray(parsed.projects)
          ? parsed.projects.map((p: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              name: String(p.name || ''),
              description: String(p.description || ''),
              url: p.url ? String(p.url) : undefined,
              technologies: [],
              highlights: Array.isArray(p.highlights) ? p.highlights.map(String) : [],
              hidden: false,
            }))
          : [],
      },
    };
  }

  throw new Error('Unrecognized JSON resume format');
}
