import React from 'react';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

/**
 * Compact monochrome skeleton for dynamically loaded secondary CV Workbench panels.
 */
export function WorkbenchPanelSkeleton() {
  return (
    <DelayedSkeletonContainer
      ariaLabel="Loading panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        padding: '20px',
        height: '100%',
        width: '100%',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Skeleton width={160} height={18} radius={6} />
        <Skeleton width={88} height={28} radius={9999} />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Skeleton width={96} height={32} radius={9999} />
        <Skeleton width={112} height={32} radius={9999} />
        <Skeleton width="100%" height={32} radius={9999} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            style={{
              padding: '14px 16px',
              borderRadius: '12px',
              border: '1px solid var(--border-primary)',
              backgroundColor: 'var(--bg-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <Skeleton width={idx % 2 === 0 ? '48%' : '38%'} height={14} radius={5} />
            <Skeleton width={idx % 2 === 0 ? '78%' : '64%'} height={11} radius={4} />
          </div>
        ))}
      </div>
    </DelayedSkeletonContainer>
  );
}
