import type { CvDetail, LanguageEntry } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';
import {
  generateResumePdfBlob,
  type ResumePdfLabels,
} from '@/lib/pdf-engine/resume-pdf-document';
import {
  buildUniqueHeaderContacts,
  normalizeLegacyPersonalLinks,
} from '@/lib/resume-presets';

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

export async function downloadTypstPdf(
  cv: CvDetail,
  labels?: PdfCompileLabels
): Promise<void> {
  const docLang = resolveDocumentLanguage(
    cv.designConfig?.documentLanguage,
    labels?.docLang || 'en'
  );
  const resolvedLabels: PdfCompileLabels = {
    ...getDocumentPdfLabels(docLang),
    ...labels,
    docLang,
  };
  const pdfBlob = await generateResumePdfBlob(cv, resolvedLabels);
  triggerBlobDownload(pdfBlob, `${safeSlug(cv)}.pdf`);
}

export function exportCvJson(cv: CvDetail): void {
  const blob = new Blob([JSON.stringify(cv, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.json`);
}

export function exportCvMarkdown(cv: CvDetail): void {
  const { personalInfo, experience, education, skills, projects, languages, certifications } =
    cv.content;
  const lines: string[] = [];

  lines.push(`# ${personalInfo.fullName || 'Untitled Candidate'}`);
  if (personalInfo.title) lines.push(`**${personalInfo.title}**`);

  const contacts = buildUniqueHeaderContacts(cv.content);
  if (contacts.length > 0) lines.push(contacts.join(' · '));
  lines.push('');

  if (personalInfo.summary?.trim()) {
    lines.push('## Summary', personalInfo.summary, '');
  }
  if (personalInfo.objective?.trim()) {
    lines.push('## Objective', personalInfo.objective, '');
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
    lines.push('## Key Projects & Initiatives');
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
    lines.push('## Skills & Competencies');
    for (const sk of visSkills) {
      lines.push(`- **${sk.name}**: ${(sk.keywords || []).join(', ')}`);
    }
    lines.push('');
  }

  const visLangs = (languages || []).filter((l) => !l.hidden && l.language.trim());
  if (visLangs.length > 0) {
    lines.push('## Languages');
    for (const lg of visLangs) {
      lines.push(
        `- **${lg.language}**: ${lg.fluency}${lg.certification ? ` (${lg.certification})` : ''}`
      );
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
  const { personalInfo, experience, education, skills, projects, languages } = cv.content;
  const esc = (s?: string | null) =>
    (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const contacts = buildUniqueHeaderContacts(cv.content).map(esc).join(' | ');
  const visLangs = (languages || []).filter((l) => !l.hidden && l.language.trim());

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(personalInfo.fullName)}</title>
  <style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111;line-height:1.4}h1{margin:0;font-size:20pt}h2{font-size:12pt;border-bottom:1px solid #333;padding-bottom:2px;margin-top:14px;text-transform:uppercase}ul{margin:4px 0 10px 18px}</style>
  </head><body>
  <h1>${esc(personalInfo.fullName)}</h1>
  <div><strong>${esc(personalInfo.title)}</strong></div>
  <div>${contacts}</div>
  ${personalInfo.summary?.trim() ? `<h2>Summary</h2><p>${esc(personalInfo.summary)}</p>` : ''}
  ${personalInfo.objective?.trim() ? `<h2>Objective</h2><p>${esc(personalInfo.objective)}</p>` : ''}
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
      ? `<h2>Projects & Initiatives</h2>` +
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
  ${
    visLangs.length
      ? `<h2>Languages</h2><ul>` +
        visLangs
          .map(
            (l) =>
              `<li><strong>${esc(l.language)}:</strong> ${esc(l.fluency)}${
                l.certification ? ` (${esc(l.certification)})` : ''
              }</li>`
          )
          .join('') +
        `</ul>`
      : ''
  }
  </body></html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.doc`);
}

function mapJsonResumeFluency(raw: unknown): LanguageEntry['fluency'] {
  const s = String(raw || '').toLowerCase();
  if (s.includes('native')) return 'native';
  if (s.includes('fluent') || s.includes('c2') || s.includes('c1')) return 'fluent';
  if (s.includes('elementary') || s.includes('basic') || s.includes('a1') || s.includes('a2')) {
    return 'elementary';
  }
  if (s.includes('intermediate') || s.includes('b1')) return 'intermediate';
  return 'professional';
}

export function parseImportedJsonToCv(rawText: string, currentCv: CvDetail): CvDetail {
  const parsed = JSON.parse(rawText);

  if (parsed && typeof parsed === 'object' && parsed.content && parsed.content.personalInfo) {
    return normalizeLegacyPersonalLinks({
      ...currentCv,
      ...parsed,
      id: parsed.id || currentCv.id,
      updatedAt: new Date().toISOString(),
    });
  }

  if (parsed && typeof parsed === 'object' && parsed.basics) {
    const b = parsed.basics;
    return normalizeLegacyPersonalLinks({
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
          summary: b.summary || '',
        },
        profiles: Array.isArray(b.profiles)
          ? b.profiles.map((p: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              network: String(p.network || 'Profile'),
              username: p.username ? String(p.username) : '',
              url: String(p.url || ''),
              hidden: false,
            }))
          : [],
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
              technologies: Array.isArray(p.keywords) ? p.keywords.map(String) : [],
              highlights: Array.isArray(p.highlights) ? p.highlights.map(String) : [],
              hidden: false,
            }))
          : [],
        languages: Array.isArray(parsed.languages)
          ? parsed.languages.map((l: Record<string, unknown>) => ({
              id: crypto.randomUUID(),
              language: String(l.language || ''),
              fluency: mapJsonResumeFluency(l.fluency),
              certification: '',
              hidden: false,
            }))
          : [],
      },
    });
  }

  throw new Error('Unrecognized JSON resume format');
}
