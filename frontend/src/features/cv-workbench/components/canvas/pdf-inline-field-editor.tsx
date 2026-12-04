'use client';

/**
 * @file pdf-inline-field-editor.tsx
 * @description In-place typography-matched text input / auto-growing textarea overlaid
 * directly on the PDF canvas at the exact scaled coordinates of the active field.
 */

import React, { useLayoutEffect, useRef, useState } from 'react';
import type { PdfFontCategory } from '@/lib/pdf-engine/forme-client';
import type { PageMapFieldNode } from '@/lib/pdf-engine/page-map';
import styles from './pdf-inline-field-editor.module.css';

export interface CanvasPageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PdfInlineFieldEditorProps {
  field: PageMapFieldNode;
  pageRect: CanvasPageRect;
  pageSizePt: { width: number; height: number };
  value: string;
  preserveDelimiterDraft?: boolean;
  darkPaper?: boolean;
  onChange: (nextValue: string) => void;
  onCommitAndClose: () => void;
  onCancel: () => void;
  onBulletEnter?: () => void;
  onBulletBackspaceEmpty?: () => void;
}

const FONT_STACK_MAP: Record<PdfFontCategory, string> = {
  serif: "'EzcvSerif', 'Times New Roman', Georgia, serif",
  sans: "'EzcvSans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'EzcvMono', 'JetBrains Mono', monospace",
};

export function PdfInlineFieldEditor({
  field,
  pageRect,
  pageSizePt,
  value,
  preserveDelimiterDraft = false,
  darkPaper = false,
  onChange,
  onCommitAndClose,
  onCancel,
  onBulletEnter,
  onBulletBackspaceEmpty,
}: PdfInlineFieldEditorProps) {
  const [localDraft, setLocalDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mountedFocusDoneRef = useRef(false);

  const displayValue = preserveDelimiterDraft ? localDraft : value;

  const scaleX = pageSizePt.width > 0 ? pageRect.width / pageSizePt.width : 1;
  const scaleY = pageSizePt.height > 0 ? pageRect.height / pageSizePt.height : 1;

  const boxLeft = pageRect.left + field.x * scaleX - 3;
  const boxTop = pageRect.top + field.y * scaleY - 2;
  const minWidth = Math.max(48, field.width * scaleX + 6);
  const minHeight = Math.max(18, field.height * scaleY + 4);

  const isMultiline = Boolean(field.style.multiline);
  const isRightAligned = field.style.textAlign === 'right';
  const isCentered = field.style.textAlign === 'center';

  // Keep width generous for right-aligned or compact single-line fields so typing doesn't clip.
  const effectiveWidth =
    !isMultiline && (isRightAligned || minWidth < 140)
      ? Math.max(minWidth, Math.min(pageRect.width - (boxLeft - pageRect.left), Math.max(minWidth, 180)))
      : minWidth;
  const adjustedLeft = isRightAligned
    ? Math.max(pageRect.left + 8, boxLeft + minWidth - effectiveWidth)
    : isCentered
      ? Math.max(pageRect.left + 8, boxLeft + (minWidth - effectiveWidth) / 2)
      : boxLeft;

  const controlStyle: React.CSSProperties = {
    fontFamily: FONT_STACK_MAP[field.style.fontCategory],
    fontSize: `${field.style.fontSizePt * scaleY}px`,
    fontWeight: field.style.fontWeight === 'bold' ? 700 : 400,
    fontStyle: field.style.fontStyle ?? 'normal',
    color: field.style.color,
    backgroundColor: field.style.bgColor,
    textAlign: field.style.textAlign ?? 'left',
    lineHeight: field.style.lineHeight ?? 1.28,
    letterSpacing: field.style.letterSpacingPt
      ? `${field.style.letterSpacingPt * scaleX}px`
      : undefined,
    textTransform: field.style.uppercase ? 'uppercase' : 'none',
    minHeight: `${minHeight}px`,
    ['--inline-border' as string]: darkPaper ? '#ffffff' : '#09090b',
    ['--inline-ring' as string]: darkPaper ? 'rgba(255,255,255,0.22)' : 'rgba(9,9,11,0.14)',
  };

  useLayoutEffect(() => {
    const el = isMultiline ? textareaRef.current : inputRef.current;
    if (!el) return;

    if (!mountedFocusDoneRef.current) {
      mountedFocusDoneRef.current = true;
      el.focus({ preventScroll: true });
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // Ignore selection range errors on unsupported inputs
      }
    }

    if (isMultiline && textareaRef.current) {
      const ta = textareaRef.current;
      ta.style.height = 'auto';
      ta.style.height = `${Math.max(minHeight, ta.scrollHeight)}px`;
    }
  }, [isMultiline, displayValue, minHeight]);

  const handleChange = (next: string) => {
    if (preserveDelimiterDraft) {
      setLocalDraft(next);
    }
    onChange(next);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
      return;
    }

    if (e.key === 'Enter') {
      if (onBulletEnter) {
        e.preventDefault();
        onBulletEnter();
        return;
      }
      if (!isMultiline) {
        e.preventDefault();
        onCommitAndClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onCommitAndClose();
      }
    }

    if (
      e.key === 'Backspace' &&
      onBulletBackspaceEmpty &&
      displayValue.trim().length === 0
    ) {
      e.preventDefault();
      onBulletBackspaceEmpty();
    }
  };

  return (
    <div
      className={styles.editorWrap}
      style={{
        left: `${adjustedLeft}px`,
        top: `${boxTop}px`,
        width: `${effectiveWidth}px`,
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {isMultiline ? (
        <textarea
          ref={textareaRef}
          rows={1}
          value={displayValue}
          placeholder={field.style.placeholder}
          className={styles.fieldControl}
          style={controlStyle}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={onCommitAndClose}
        />
      ) : (
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          placeholder={field.style.placeholder}
          className={styles.fieldControl}
          style={controlStyle}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={onCommitAndClose}
        />
      )}
    </div>
  );
}
