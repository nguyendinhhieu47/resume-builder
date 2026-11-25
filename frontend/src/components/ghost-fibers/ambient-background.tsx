'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/lib/theme';
import { GhostFibers } from './GhostFibers';

/**
 * Full-viewport ambient WebGL2 GhostFibers background in monochrome silver/white.
 * Automatically steps aside in the CV Builder so the A4 document workspace stays crisp.
 */
export function AmbientBackground() {
  const pathname = usePathname();
  const { theme } = useTheme();

  if (pathname.startsWith('/cv-builder') || pathname.startsWith('/cover-letter-builder')) {
    return null;
  }

  const isLight = theme === 'light';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <GhostFibers
        glowColor={isLight ? '#52525b' : '#d4d4d8'}
        secondaryColor={isLight ? '#a1a1aa' : '#52525b'}
        lineColor={isLight ? '#18181b' : '#ffffff'}
        speed={0.35}
        threads={38}
        density={0.6}
        layers={2}
        depthOfField={0.5}
        glow={isLight ? 0.25 : 0.45}
        brightness={isLight ? 0.28 : 0.55}
        vignette={0.42}
        grain={0.02}
        lightMode={isLight}
        particles={0.25}
        sparkle={0.3}
        mouseInteraction={false}
        pulseOnClick={false}
        dpr={1}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: isLight
            ? 'radial-gradient(circle at 50% 18%, rgba(250, 250, 250, 0.72) 0%, rgba(250, 250, 250, 0.94) 76%)'
            : 'radial-gradient(circle at 50% 18%, rgba(8, 8, 10, 0.28) 0%, rgba(8, 8, 10, 0.82) 78%)',
        }}
      />
    </div>
  );
}
