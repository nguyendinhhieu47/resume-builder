'use client';

/**
 * @file use-pointer-reorder.ts
 * @description Reusable pointer-based drag-and-drop hook with a 6px click-vs-drag threshold,
 * auto-scrolling, Escape cancel, click suppression after drag, and vertical drop-slot calculation.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { computeVerticalDropSlot, type VerticalRect } from '../lib/cv-reorder';

const DRAG_THRESHOLD_PX = 6;
const AUTO_SCROLL_EDGE_PX = 48;
const AUTO_SCROLL_MAX_SPEED = 14;
const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [contenteditable="true"], [data-no-drag="true"]';

export interface ActivePointerDrag<TId extends string> {
  id: TId;
  fromIndex: number;
  label: string;
  pointerX: number;
  pointerY: number;
  insertIndex: number;
  indicatorTopPx: number;
}

export interface DragItemProps<TId extends string> {
  'data-drag-item-id': TId;
  'data-drag-group': string;
  onPointerDown: (e: React.PointerEvent) => void;
}

export interface DragHandleProps {
  'data-drag-handle': 'true';
  onPointerDown: (e: React.PointerEvent) => void;
  onClick: (e: React.MouseEvent) => void;
}

export interface UsePointerReorderOptions<TId extends string> {
  itemIds: readonly TId[];
  listRef: React.RefObject<HTMLElement | null>;
  scrollRef?: React.RefObject<HTMLElement | null>;
  onReorder: (id: TId, fromIndex: number, toIndex: number) => void;
  disabled?: boolean;
}

function findScrollContainer(
  listEl: HTMLElement | null,
  explicit?: HTMLElement | null
): HTMLElement | null {
  if (explicit) return explicit;
  if (!listEl) return null;
  const marked = listEl.closest<HTMLElement>('[data-editor-scroll="true"]');
  if (marked) return marked;
  let cur: HTMLElement | null = listEl.parentElement;
  while (cur) {
    const style = window.getComputedStyle(cur);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      cur.scrollHeight > cur.clientHeight
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export function suppressNextClick() {
  const stopClick = (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
  };
  window.addEventListener('click', stopClick, { capture: true, once: true });
  window.setTimeout(() => {
    window.removeEventListener('click', stopClick, { capture: true });
  }, 120);
}

export function usePointerReorder<TId extends string>({
  itemIds,
  listRef,
  scrollRef,
  onReorder,
  disabled = false,
}: UsePointerReorderOptions<TId>) {
  const dragGroupId = useId();
  const [activeDrag, setActiveDrag] = useState<ActivePointerDrag<TId> | null>(null);

  const itemIdsRef = useRef(itemIds);
  const onReorderRef = useRef(onReorder);
  const disabledRef = useRef(disabled);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    itemIdsRef.current = itemIds;
    onReorderRef.current = onReorder;
    disabledRef.current = disabled;
  }, [itemIds, onReorder, disabled]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const measureAndComputeSlot = useCallback(
    (pointerY: number): { insertIndex: number; indicatorTopPx: number } => {
      const listEl = listRef.current;
      if (!listEl) return { insertIndex: 0, indicatorTopPx: 0 };

      const listRect = listEl.getBoundingClientRect();
      const children = listEl.querySelectorAll<HTMLElement>('[data-drag-item-id]');
      const byId = new Map<string, VerticalRect>();
      for (const child of children) {
        if (child.getAttribute('data-drag-group') !== dragGroupId) continue;
        const childId = child.getAttribute('data-drag-item-id');
        if (!childId) continue;
        const r = child.getBoundingClientRect();
        byId.set(childId, { top: r.top, bottom: r.bottom });
      }

      const orderedRects: VerticalRect[] = [];
      for (const id of itemIdsRef.current) {
        const rect = byId.get(id);
        if (rect) orderedRects.push(rect);
      }

      const { insertIndex, indicatorY } = computeVerticalDropSlot(pointerY, orderedRects);
      return {
        insertIndex,
        indicatorTopPx: indicatorY - listRect.top,
      };
    },
    [listRef, dragGroupId]
  );

  const startPendingDrag = useCallback(
    (
      e: React.PointerEvent,
      id: TId,
      fromIndex: number,
      label: string,
      fromHandle: boolean
    ) => {
      if (disabledRef.current || itemIdsRef.current.length < 2) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (!fromHandle) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest(INTERACTIVE_SELECTOR)) return;
      } else {
        e.stopPropagation();
      }

      cleanupRef.current?.();

      const startX = e.clientX;
      const startY = e.clientY;
      const pointerId = e.pointerId;
      let dragging = false;
      let lastX = startX;
      let lastY = startY;
      let latestInsertIndex = fromIndex;
      let rafId: number | null = null;
      const scrollEl = findScrollContainer(listRef.current, scrollRef?.current ?? null);

      const updateDragAt = (clientX: number, clientY: number) => {
        const { insertIndex, indicatorTopPx } = measureAndComputeSlot(clientY);
        latestInsertIndex = insertIndex;
        setActiveDrag({
          id,
          fromIndex,
          label,
          pointerX: clientX,
          pointerY: clientY,
          insertIndex,
          indicatorTopPx,
        });
      };

      const stepAutoScroll = () => {
        if (!dragging || !scrollEl) {
          rafId = null;
          return;
        }
        const rect = scrollEl.getBoundingClientRect();
        let delta = 0;
        if (lastY < rect.top + AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.max(0, (rect.top + AUTO_SCROLL_EDGE_PX - lastY) / AUTO_SCROLL_EDGE_PX);
          delta = -Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
        } else if (lastY > rect.bottom - AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.max(0, (lastY - (rect.bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX);
          delta = Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
        }

        if (delta !== 0) {
          const before = scrollEl.scrollTop;
          scrollEl.scrollTop += delta;
          if (scrollEl.scrollTop !== before) {
            updateDragAt(lastX, lastY);
          }
        }
        rafId = window.requestAnimationFrame(stepAutoScroll);
      };

      const finish = (commit: boolean) => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown);
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        cleanupRef.current = null;

        if (dragging) {
          suppressNextClick();
          setActiveDrag(null);
          if (commit) {
            const toIndex =
              latestInsertIndex > fromIndex ? latestInsertIndex - 1 : latestInsertIndex;
            if (toIndex !== fromIndex) {
              onReorderRef.current(id, fromIndex, toIndex);
            }
          }
        }
      };

      const onPointerMove = (moveEvt: PointerEvent) => {
        if (moveEvt.pointerId !== pointerId) return;
        lastX = moveEvt.clientX;
        lastY = moveEvt.clientY;

        if (!dragging) {
          if (Math.hypot(lastX - startX, lastY - startY) < DRAG_THRESHOLD_PX) {
            return;
          }
          dragging = true;
          document.body.style.userSelect = 'none';
          document.body.style.cursor = 'grabbing';
          if (scrollEl && rafId === null) {
            rafId = window.requestAnimationFrame(stepAutoScroll);
          }
        }

        updateDragAt(lastX, lastY);
      };

      const onPointerUp = (upEvt: PointerEvent) => {
        if (upEvt.pointerId !== pointerId) return;
        finish(true);
      };

      const onPointerCancel = (cancelEvt: PointerEvent) => {
        if (cancelEvt.pointerId !== pointerId) return;
        finish(false);
      };

      const onKeyDown = (keyEvt: KeyboardEvent) => {
        if (keyEvt.key === 'Escape') {
          keyEvt.preventDefault();
          finish(false);
        }
      };

      cleanupRef.current = () => finish(false);

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('keydown', onKeyDown);
    },
    [listRef, scrollRef, measureAndComputeSlot]
  );

  const getItemProps = useCallback(
    (id: TId, index: number, label: string): DragItemProps<TId> => ({
      'data-drag-item-id': id,
      'data-drag-group': dragGroupId,
      onPointerDown: (e: React.PointerEvent) => startPendingDrag(e, id, index, label, false),
    }),
    [dragGroupId, startPendingDrag]
  );

  const getHandleProps = useCallback(
    (id: TId, index: number, label: string): DragHandleProps => ({
      'data-drag-handle': 'true',
      onPointerDown: (e: React.PointerEvent) => startPendingDrag(e, id, index, label, true),
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    }),
    [startPendingDrag]
  );

  return {
    activeDrag,
    getItemProps,
    getHandleProps,
  };
}
