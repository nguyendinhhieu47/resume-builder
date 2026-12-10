'use client';

/**
 * @file pdf-block-action-bar.tsx
 * @description Compact monochrome action bar anchored to the active block on the PDF canvas
 * (+ Bullet, + Fields, + Add, Hide/Show, Section Up/Down, Delete).
 */

import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PageMapNode } from '@/lib/pdf-engine/page-map';
import type { ListSectionId } from '../../lib/editor-selection';
import { isHighlightSection, type HighlightSectionId } from '../../lib/inline-field-binding';
import styles from './pdf-block-action-bar.module.css';

export interface PdfBlockActionLabels {
  addBullet: string;
  addDetails: string;
  addEntry: string;
  hideEntry: string;
  showEntry: string;
  deleteEntry: string;
  moveSectionUp: string;
  moveSectionDown: string;
  moveItemUp: string;
  moveItemDown: string;
  askAi?: string;
}

export interface PdfBlockActionBarProps {
  node: PageMapNode;
  label: string;
  placeBottom: boolean;
  isHidden?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  labels: PdfBlockActionLabels;
  onAddBullet?: (sectionId: HighlightSectionId, itemId: string) => void;
  onOpenDetails?: (sectionId: ListSectionId, itemId: string, anchorNode: PageMapNode) => void;
  onToggleHide?: (sectionId: ListSectionId, itemId: string) => void;
  onDeleteItem?: (sectionId: ListSectionId, itemId: string) => void;
  onAddSectionItem?: (sectionId: ListSectionId) => void;
  onMoveSection?: (sectionKey: ResumeSectionOrderKey, direction: 'up' | 'down') => void;
  onMoveItem?: (sectionId: ListSectionId, itemId: string, direction: 'up' | 'down') => void;
  onAskAi?: (node: PageMapNode) => void;
}

const REORDERABLE_SECTIONS = new Set<string>([
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'languages',
  'certifications',
  'awards',
  'volunteer',
  'interests',
  'references',
]);

const DETAIL_CAPABLE_SECTIONS = new Set<string>([
  'experience',
  'education',
  'projects',
  'volunteer',
  'certifications',
  'awards',
  'references',
  'skills',
]);

export function PdfBlockActionBar({
  node,
  label,
  placeBottom,
  isHidden = false,
  canMoveUp = true,
  canMoveDown = true,
  labels,
  onAddBullet,
  onOpenDetails,
  onToggleHide,
  onDeleteItem,
  onAddSectionItem,
  onMoveSection,
  onMoveItem,
  onAskAi,
}: PdfBlockActionBarProps) {
  const preventFocusLoss = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className={`${styles.bar} ${placeBottom ? styles.barBottom : ''}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className={styles.label}>{label}</span>

      {node.kind === 'item' ? (
        <>
          <span className={styles.sep} />
          {isHighlightSection(node.sectionId) && onAddBullet ? (
            <button
              type="button"
              className={styles.actionBtn}
              onMouseDown={preventFocusLoss}
              onClick={(e) => {
                e.stopPropagation();
                onAddBullet(node.sectionId as HighlightSectionId, node.itemId);
              }}
              title={labels.addBullet}
            >
              <Plus size={11} />
              <span>{labels.addBullet.replace(/^\+\s*/, '')}</span>
            </button>
          ) : null}

          {DETAIL_CAPABLE_SECTIONS.has(node.sectionId) && onOpenDetails ? (
            <button
              type="button"
              className={styles.actionBtn}
              onMouseDown={preventFocusLoss}
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails(node.sectionId as ListSectionId, node.itemId, node);
              }}
              title={labels.addDetails}
            >
              <SlidersHorizontal size={11} />
              <span>{labels.addDetails.replace(/^\+\s*/, '')}</span>
            </button>
          ) : null}

          {onMoveItem ? (
            <>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                disabled={!canMoveUp}
                onMouseDown={preventFocusLoss}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveItem(node.sectionId as ListSectionId, node.itemId, 'up');
                }}
                title={labels.moveItemUp}
                aria-label={labels.moveItemUp}
              >
                <ArrowUp size={11} />
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                disabled={!canMoveDown}
                onMouseDown={preventFocusLoss}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveItem(node.sectionId as ListSectionId, node.itemId, 'down');
                }}
                title={labels.moveItemDown}
                aria-label={labels.moveItemDown}
              >
                <ArrowDown size={11} />
              </button>
            </>
          ) : null}

          {onToggleHide ? (
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
              onMouseDown={preventFocusLoss}
              onClick={(e) => {
                e.stopPropagation();
                onToggleHide(node.sectionId as ListSectionId, node.itemId);
              }}
              title={isHidden ? labels.showEntry : labels.hideEntry}
              aria-label={isHidden ? labels.showEntry : labels.hideEntry}
            >
              {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
            </button>
          ) : null}

          {onDeleteItem ? (
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
              onMouseDown={preventFocusLoss}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteItem(node.sectionId as ListSectionId, node.itemId);
              }}
              title={labels.deleteEntry}
              aria-label={labels.deleteEntry}
            >
              <Trash2 size={11} />
            </button>
          ) : null}
        </>
      ) : null}

      {node.kind === 'section' ? (
        <>
          <span className={styles.sep} />
          {onAddSectionItem ? (
            <button
              type="button"
              className={styles.actionBtn}
              onMouseDown={preventFocusLoss}
              onClick={(e) => {
                e.stopPropagation();
                onAddSectionItem(node.sectionId as ListSectionId);
              }}
              title={labels.addEntry}
            >
              <Plus size={11} />
              <span>{labels.addEntry.replace(/^\+\s*/, '')}</span>
            </button>
          ) : null}

          {REORDERABLE_SECTIONS.has(node.sectionId) && onMoveSection ? (
            <>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                disabled={!canMoveUp}
                onMouseDown={preventFocusLoss}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveSection(node.sectionId as ResumeSectionOrderKey, 'up');
                }}
                title={labels.moveSectionUp}
                aria-label={labels.moveSectionUp}
              >
                <ArrowUp size={11} />
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.iconOnlyBtn}`}
                disabled={!canMoveDown}
                onMouseDown={preventFocusLoss}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveSection(node.sectionId as ResumeSectionOrderKey, 'down');
                }}
                title={labels.moveSectionDown}
                aria-label={labels.moveSectionDown}
              >
                <ArrowDown size={11} />
              </button>
            </>
          ) : null}
        </>
      ) : null}

      {onAskAi && labels.askAi ? (
        <>
          <span className={styles.sep} />
          <button
            type="button"
            className={styles.actionBtn}
            onMouseDown={preventFocusLoss}
            onClick={(e) => {
              e.stopPropagation();
              onAskAi(node);
            }}
            title={labels.askAi}
          >
            <Sparkles size={11} />
            <span>{labels.askAi}</span>
          </button>
        </>
      ) : null}
    </div>
  );
}
