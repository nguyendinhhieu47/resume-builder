/**
 * @file error.tsx
 * @description Error boundary of the root segment.
 */

'use client';

import React from 'react';

import { ErrorBoundaryView, type ErrorBoundaryProps } from './error-boundary-view';

export default function RootError(props: ErrorBoundaryProps) {
  return <ErrorBoundaryView {...props} messageKey="pageError" />;
}
