/**
 * @file layout.tsx
 * @description Layout for the (editorial) Route Group.
 *
 * Configured with `density="spacious"` for long-form reading and technical documentation.
 */

import React from 'react';

export default function EditorialLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div data-density="spacious">{children}</div>;
}
