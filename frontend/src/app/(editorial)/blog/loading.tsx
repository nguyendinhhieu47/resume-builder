import React from 'react';
import { EditorialSkeleton } from '@/components/editorial-skeleton';

export default function BlogLoading() {
  return <EditorialSkeleton cards={6} />;
}
