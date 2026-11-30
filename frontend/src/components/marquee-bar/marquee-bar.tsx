/**
 * @file marquee-bar.tsx
 * @description Tactile schematic Marquee Bar showing engineering platform highlights.
 */

import React from 'react';

const MARQUEE_ITEMS = [
  'Clean Resume Templates',
  'Live PDF Preview',
  'Job Match Check',
  'Missing Keyword Hints',
  'Cover Letter Builder',
  'Application Tracker',
  'Instant PDF Export',
  'Free & Open Source',
  'Privacy-First',
  'No Watermarks',
];

export function MarqueeBar() {
  return (
    <div className="marquee-bar" aria-hidden="true">
      <div className="marquee-bar__track">
        {MARQUEE_ITEMS.map((item, i) => (
          <span key={`m1-${i}`} className="marquee-bar__item">
            {item}
          </span>
        ))}
        {MARQUEE_ITEMS.map((item, i) => (
          <span key={`m2-${i}`} className="marquee-bar__item">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
