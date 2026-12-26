'use client';

/** The frame of the CV builder and the cover letter builder. No React Aria. */

import { useRef, type ReactNode } from 'react';

import { NavigationBar, type NavigationBarProps } from '@/components/navigation-bar';
import { NavigationRail, type NavigationItem } from '@/components/navigation-rail';

import { BackLink, type EditorBack } from './back-link';
import { SplitPane } from './split-pane';
import { usePressHold } from './use-press-hold';
import styles from './editor-shell.module.css';

export interface EditorMode<Id extends string> {
  id: Id;
  label: string;
  /** For the bottom bar, when `label` is too long for it. */
  shortLabel?: string;
  icon: ReactNode;
}

export interface EditorShellProps<Id extends string> {
  /** Three to five. */
  modes: EditorMode<Id>[];
  activeMode: Id;
  onModeChange: (id: Id) => void;
  /** Names both navigations. */
  modesLabel: string;
  back: EditorBack;
  /** An `<EditorTopBar>`. */
  topBar: ReactNode;
  /** A conflict banner. */
  banner?: ReactNode;
  panel: ReactNode;
  /** Stays in the panel's lower corner: the right one, below 900px the left one. Its parent fills the panel. */
  panelCorner?: ReactNode;
  preview: ReactNode;
  /** `preview`: the preview fills the stage. */
  view: 'both' | 'preview';
  splitStorageKey: string;
  /** The panel's share of the width in percent, until someone moves the splitter. 50 if left out. */
  defaultSplitRatio?: number;
  splitterLabel: string;
  /** Shown below 900px, above the bottom bar. */
  mobileFab?: ReactNode;
}

/** Fills its parent's height; only the panel and the preview scroll. */
export function EditorShell<Id extends string>({
  modes,
  activeMode,
  onModeChange,
  modesLabel,
  back,
  topBar,
  banner,
  panel,
  panelCorner,
  preview,
  view,
  splitStorageKey,
  defaultSplitRatio,
  splitterLabel,
  mobileFab,
}: EditorShellProps<Id>) {
  const rootRef = useRef<HTMLDivElement>(null);
  usePressHold(rootRef);

  const items = (short: boolean): NavigationItem[] =>
    modes.map(({ id, label, shortLabel, icon }) => ({
      id,
      label: short ? (shortLabel ?? label) : label,
      icon,
      onPress: () => onModeChange(id),
    }));

  return (
    <div ref={rootRef} className={styles.shell}>
      <NavigationRail
        className={styles.rail}
        aria-label={modesLabel}
        activeId={activeMode}
        header={<BackLink back={back} className={styles.railBack} />}
        items={items(false)}
      />
      <div className={styles.column}>
        {topBar}
        {banner}
        <div className={mobileFab ? `${styles.stage} ${styles.withFab}` : styles.stage}>
          <SplitPane
            panel={panel}
            panelCorner={panelCorner}
            preview={preview}
            view={view}
            storageKey={splitStorageKey}
            defaultRatio={defaultSplitRatio}
            splitterLabel={splitterLabel}
            panelKey={activeMode}
          />
          {mobileFab ? (
            <div className={styles.fab} data-floating-button="">
              {mobileFab}
            </div>
          ) : null}
        </div>
        <NavigationBar
          className={styles.bottomBar}
          aria-label={modesLabel}
          activeId={activeMode}
          items={items(true) as NavigationBarProps['items']}
        />
      </div>
    </div>
  );
}
