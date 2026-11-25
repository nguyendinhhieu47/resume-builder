/**
 * @file marquee-bar.tsx
 * @description Tactile schematic Marquee Bar showing engineering platform highlights.
 */

import React from 'react';

const MARQUEE_ITEMS = [
  'ATS-Compliant CV Builder',
  'Real-Time CV Scoring',
  'Google XYZ Formula',
  'Job Description Matcher',
  'Skill Gap Detector',
  'PDF Machine X-Ray',
  'Typst PDF Engine (85ms)',
  '100% Client-Side Privacy',
  'Harvard Single-Column Layout',
  'Zero Subscription Fees',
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
