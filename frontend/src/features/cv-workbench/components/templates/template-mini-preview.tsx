'use client';

/**
 * @file template-mini-preview.tsx
 * @description Spec-driven miniature template wireframe + IntersectionObserver-gated live
 * PDF thumbnail loader shared by `TemplatePickerPanel` and `TemplateGallery`.
 */

import React, { useEffect, useRef, useState } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import { useLiveTemplateThumbnail } from '@/lib/pdf-engine/pdf-thumbnail';
import { resolvePdfPalette } from '@/lib/pdf-engine/pdf-theme';
import type { ResumePdfLabels } from '@/lib/pdf-engine/resume-pdf-document';
import { getTemplateSpec } from '@/lib/pdf-engine/template-specs';
import type { CvTemplate } from '../../lib/templates';
import styles from './template-picker-panel.module.css';

function MiniTemplateSchematic({ template }: { template: CvTemplate }) {
  const spec = getTemplateSpec(template.id);
  const palette = resolvePdfPalette(template.id);
  const isRight = spec.defaultSidebarSide === 'right';
  const hasColoredSidebar =
    spec.sidebarStyle === 'solid-primary' ||
    spec.sidebarStyle === 'solid-dark' ||
    spec.sidebarStyle === 'tinted';

  const headerBand =
    spec.headerStyle === 'solid-band' || spec.headerStyle === 'tinted-band';

  const lineInk = palette.bodyInk;
  const mutedInk = palette.secRule;
  const accent = palette.hdrRule;

  const sidebarBlock = (
    <div
      style={{
        backgroundColor: hasColoredSidebar ? palette.sidebarBg : undefined,
        borderLeft:
          spec.sidebarStyle === 'bordered' && isRight ? `1px solid ${mutedInk}` : undefined,
        borderRight:
          spec.sidebarStyle === 'bordered' && !isRight ? `1px solid ${mutedInk}` : undefined,
        padding: hasColoredSidebar ? '4px' : '2px',
        borderRadius: '2px',
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
      }}
    >
      {spec.headerPlacement === 'sidebar-only' ? (
        <div
          style={{
            backgroundColor: spec.headerStyle === 'solid-band' ? palette.headerBg : undefined,
            padding: spec.headerStyle === 'solid-band' ? '3px' : 0,
            borderRadius: '2px',
            marginBottom: '2px',
          }}
        >
          <div
            style={{
              fontSize: '4px',
              fontWeight: 700,
              color:
                spec.headerStyle === 'solid-band'
                  ? palette.headerInk || '#fff'
                  : palette.sidebarInk || palette.nameInk,
            }}
          >
            ALEX MERCER
          </div>
          <div
            style={{
              height: '1px',
              width: '70%',
              marginTop: '1px',
              backgroundColor: palette.sidebarSubInk || accent,
            }}
          />
        </div>
      ) : null}
      <div
        style={{
          fontSize: '3.5px',
          fontWeight: 700,
          color: palette.sidebarSubInk || accent,
        }}
      >
        SKILLS
      </div>
      {spec.skillStyle === 'bars' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {[0.88, 0.72, 0.6].map((ratio, idx) => (
            <div
              key={idx}
              style={{
                height: '2px',
                width: '100%',
                backgroundColor: palette.sidebarInk || mutedInk,
                opacity: 0.25,
                borderRadius: '1px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.round(ratio * 100)}%`,
                  backgroundColor: accent,
                }}
              />
            </div>
          ))}
        </div>
      ) : spec.skillStyle === 'dots' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {[5, 4, 3].map((lvl, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ height: '1.5px', width: '48%', backgroundColor: palette.sidebarInk || mutedInk, opacity: 0.55 }} />
              <span style={{ display: 'flex', gap: '1px' }}>
                {[0, 1, 2, 3, 4].map((d) => (
                  <span
                    key={d}
                    style={{
                      width: '2px',
                      height: '2px',
                      borderRadius: '99px',
                      backgroundColor: d < lvl ? accent : palette.sidebarInk || mutedInk,
                      opacity: d < lvl ? 1 : 0.25,
                    }}
                  />
                ))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5px' }}>
          <span style={{ height: '3px', width: '42%', backgroundColor: palette.sidebarInk || mutedInk, opacity: 0.45, borderRadius: '2px' }} />
          <span style={{ height: '3px', width: '48%', backgroundColor: palette.sidebarInk || mutedInk, opacity: 0.35, borderRadius: '2px' }} />
          <span style={{ height: '3px', width: '60%', backgroundColor: palette.sidebarInk || mutedInk, opacity: 0.4, borderRadius: '2px' }} />
        </div>
      )}
      <div
        style={{
          fontSize: '3.5px',
          fontWeight: 700,
          marginTop: '3px',
          color: palette.sidebarSubInk || accent,
        }}
      >
        EDUCATION
      </div>
      <div style={{ height: '1.5px', width: '85%', backgroundColor: palette.sidebarInk || lineInk, opacity: 0.5 }} />
      <div style={{ height: '1.5px', width: '65%', backgroundColor: palette.sidebarInk || lineInk, opacity: 0.3 }} />
    </div>
  );

  const mainLines = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1 }}>
      {spec.columns === 2 && spec.headerPlacement === 'main-only' ? (
        <div
          style={{
            backgroundColor: headerBand ? palette.headerBg : undefined,
            padding: headerBand ? '4px' : '0 0 3px',
            borderBottom: !headerBand ? `1px solid ${accent}` : undefined,
            borderRadius: '2px',
            marginBottom: '2px',
          }}
        >
          <div
            style={{
              fontSize: '5px',
              fontWeight: 700,
              color: headerBand ? palette.headerInk || '#fff' : palette.nameInk,
            }}
          >
            ALEX MERCER
          </div>
          <div style={{ height: '1px', width: '50%', backgroundColor: headerBand ? '#fff' : accent, opacity: 0.7, marginTop: '1px' }} />
        </div>
      ) : null}

      <div
        style={{
          border:
            spec.sectionDecoration === 'card' || spec.layoutMode === 'ruled-grid'
              ? `0.8px solid ${mutedInk}`
              : undefined,
          borderLeft: spec.sectionDecoration === 'timeline' ? `1.5px solid ${accent}` : undefined,
          padding:
            spec.sectionDecoration === 'card' || spec.layoutMode === 'ruled-grid'
              ? '3px'
              : spec.sectionDecoration === 'timeline'
                ? '0 0 0 4px'
                : 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
        }}
      >
        <div style={{ fontSize: '3.8px', fontWeight: 700, color: accent }}>
          {spec.headingStyle === 'numbered' ? '01 / EXPERIENCE' : 'EXPERIENCE'}
        </div>
        <div style={{ height: '1.5px', width: '90%', backgroundColor: lineInk, opacity: 0.7 }} />
        <div style={{ height: '1.5px', width: '100%', backgroundColor: lineInk, opacity: 0.35 }} />
        <div style={{ height: '1.5px', width: '78%', backgroundColor: lineInk, opacity: 0.35 }} />
      </div>

      <div
        style={{
          border:
            spec.sectionDecoration === 'card' || spec.layoutMode === 'ruled-grid'
              ? `0.8px solid ${mutedInk}`
              : undefined,
          borderLeft: spec.sectionDecoration === 'timeline' ? `1.5px solid ${accent}` : undefined,
          padding:
            spec.sectionDecoration === 'card' || spec.layoutMode === 'ruled-grid'
              ? '3px'
              : spec.sectionDecoration === 'timeline'
                ? '0 0 0 4px'
                : 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
          marginTop: '2px',
        }}
      >
        <div style={{ fontSize: '3.8px', fontWeight: 700, color: accent }}>
          {spec.headingStyle === 'numbered' ? '02 / PROJECTS' : 'PROJECTS'}
        </div>
        <div style={{ height: '1.5px', width: '82%', backgroundColor: lineInk, opacity: 0.65 }} />
        <div style={{ height: '1.5px', width: '95%', backgroundColor: lineInk, opacity: 0.35 }} />
      </div>
    </div>
  );

  return (
    <div
      className={styles.miniSheet}
      style={{
        backgroundColor: palette.pageBg,
        color: palette.bodyInk,
        padding: spec.pageTopBarWidth ? '0 10px 10px' : '10px',
        fontFamily:
          spec.defaultFont === 'mono'
            ? "'JetBrains Mono', monospace"
            : spec.defaultFont === 'serif'
              ? 'Georgia, serif'
              : "'EzcvSans', sans-serif",
      }}
    >
      {spec.pageTopBarWidth ? (
        <div
          style={{
            height: '3px',
            margin: '0 -10px 6px',
            backgroundColor: accent,
          }}
        />
      ) : null}

      {spec.columns === 1 || spec.headerPlacement === 'full-width' ? (
        <div
          style={{
            backgroundColor: headerBand ? palette.headerBg : undefined,
            padding: headerBand ? '5px 6px' : '0 0 4px',
            border:
              spec.headerStyle === 'boxed-grid' ? `1px solid ${accent}` : undefined,
            borderLeft:
              spec.headerStyle === 'accent-left-bar' ? `2.5px solid ${accent}` : undefined,
            paddingLeft: spec.headerStyle === 'accent-left-bar' ? '5px' : headerBand ? '6px' : undefined,
            borderBottom:
              !headerBand && spec.headerStyle !== 'boxed-grid' && spec.headerStyle !== 'accent-left-bar'
                ? `1px solid ${accent}`
                : undefined,
            textAlign: spec.headerStyle === 'classic-centered' ? 'center' : 'left',
            marginBottom: '5px',
          }}
        >
          <div
            style={{
              fontSize: '5.5px',
              fontWeight: 700,
              color: headerBand ? palette.headerInk || '#fff' : palette.nameInk,
            }}
          >
            {spec.headerStyle === 'terminal' ? '> ALEX MERCER' : 'ALEX MERCER'}
          </div>
          <div
            style={{
              fontSize: '3px',
              color: headerBand ? palette.headerInk || '#fff' : palette.subInk,
              opacity: 0.85,
            }}
          >
            Principal Architect · San Francisco
          </div>
        </div>
      ) : null}

      {spec.columns === 2 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isRight ? '1fr 38%' : '38% 1fr',
            gap: '6px',
            flex: 1,
          }}
        >
          {isRight ? (
            <>
              {mainLines}
              {sidebarBlock}
            </>
          ) : (
            <>
              {sidebarBlock}
              {mainLines}
            </>
          )}
        </div>
      ) : (
        mainLines
      )}
    </div>
  );
}

export interface LazyTemplateThumbnailProps {
  cv: CvDetail;
  template: CvTemplate;
  labels?: ResumePdfLabels;
  className?: string;
}

export function LazyTemplateThumbnail({
  cv,
  template,
  labels,
  className,
}: LazyTemplateThumbnailProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      const raf = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { dataUrl, loading } = useLiveTemplateThumbnail(
    cv,
    template.id,
    { ...labels, templateName: template.name },
    isVisible
  );

  return (
    <div ref={hostRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={`${template.name} live preview`}
          className={className || styles.cardImage}
        />
      ) : (
        <MiniTemplateSchematic template={template} />
      )}
      {loading && <span className={styles.thumbLoadingOverlay}>Rendering...</span>}
    </div>
  );
}
