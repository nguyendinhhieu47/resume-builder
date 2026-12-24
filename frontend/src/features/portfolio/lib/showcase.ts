/**
 * The templates on the home page's sheets: ATS-friendly ones only, the plainest first.
 * `spot` is the sheet's place in the picture; the order here is the reading order.
 */
export const SHOWCASE = [
  { id: 'harvard-ats-clean', spot: 'front', shape: 'flower' },
  { id: 'tech-minimal', spot: 'left', shape: 'clover' },
  { id: 'timeline-atlas', spot: 'right', shape: 'cookie' },
] as const;

/** Skills the job match reports missing from the sample CV when a job ad asks for them (tested). */
export const EXAMPLE_MISSING_SKILLS = ['Python', 'GraphQL', 'Azure'] as const;
