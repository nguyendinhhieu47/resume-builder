/**
 * @file error.tsx
 * @description Error boundary of the CV workbench, so a fault there leaves the root layout up.
 */

'use client';

import React from 'react';

import { ErrorBoundaryView, type ErrorBoundaryProps } from '@/app/error-boundary-view';

export default function WorkbenchError(props: ErrorBoundaryProps) {
  return <ErrorBoundaryView {...props} messageKey="builderError" />;
}
