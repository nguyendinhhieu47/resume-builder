/**
 * @file category-icon.tsx
 * @description Icon mapping helper for architectural and blog topic categories.
 */

import React from 'react';
import {
  Server,
  FileSearch,
  Sparkles,
  HardDrive,
  Gauge,
  Activity,
  type LucideProps,
} from 'lucide-react';

export interface CategoryIconProps {
  name: string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function CategoryIcon({
  name,
  size = 14,
  className = '',
  strokeWidth = 1.8,
}: CategoryIconProps) {
  const props: LucideProps = { size, strokeWidth, className };

  switch (name) {
    case 'server':
    case 'sys-design':
    case 'distributed-systems':
      return <Server {...props} />;

    case 'file-search':
    case 'ats-core':
    case 'ats-parsing':
      return <FileSearch {...props} />;

    case 'sparkles':
    case 'vector-ai':
    case 'semantic-search':
      return <Sparkles {...props} />;

    case 'hard-drive':
    case 'kernel-io':
    case 'bare-metal':
      return <HardDrive {...props} />;

    case 'gauge':
    case 'benchmark':
      return <Gauge {...props} />;

    case 'activity':
    case 'concurrency':
    case 'real-time':
      return <Activity {...props} />;

    default:
      return <Server {...props} />;
  }
}
