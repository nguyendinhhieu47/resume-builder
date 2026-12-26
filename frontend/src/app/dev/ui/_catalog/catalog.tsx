'use client';

import { Moon, Sun } from 'lucide-react';

import { Button } from '@/components/button';
import { useTheme } from '@/lib/theme';

import { ButtonsSection } from './buttons-section';
import { CardsSection } from './cards-section';
import styles from './catalog.module.css';
import { ColorsSection } from './colors-section';
import { EditorShellSection } from './editor-shell-section';
import { FeedbackSection } from './feedback-section';
import { FormsSection } from './forms-section';
import { MascotSection } from './mascot-section';
import { NavigationSection } from './navigation-section';
import { OverlaysSection } from './overlays-section';
import { SelectionSection } from './selection-section';
import { ShapesSection } from './shapes-section';

export function Catalog() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className={styles.catalog}>
      <header className={styles.header}>
        <h1 className={styles.title}>UI catalog</h1>
        <Button variant="tonal" icon={theme === 'dark' ? <Moon /> : <Sun />} onPress={toggleTheme}>
          Theme: {theme}
        </Button>
      </header>
      <ColorsSection />
      <ButtonsSection />
      <ShapesSection />
      <CardsSection />
      <SelectionSection />
      <FormsSection />
      <OverlaysSection />
      <FeedbackSection />
      <NavigationSection />
      <MascotSection />
      <EditorShellSection />
    </div>
  );
}
