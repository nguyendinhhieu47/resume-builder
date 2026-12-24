'use client';

import { STATUS_ROLES } from '@/lib/status-role';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

/** Role and, where it has one, the role its text is drawn in. */
const SYSTEM_ROLES: Array<[role: string, on?: string]> = [
  ['primary', 'on-primary'],
  ['primary-container', 'on-primary-container'],
  ['secondary', 'on-secondary'],
  ['secondary-container', 'on-secondary-container'],
  ['tertiary', 'on-tertiary'],
  ['tertiary-container', 'on-tertiary-container'],
  ['error', 'on-error'],
  ['error-container', 'on-error-container'],
  ['surface', 'on-surface'],
  ['surface', 'on-surface-variant'],
  ['surface', 'on-surface-muted'],
  ['surface-dim', 'on-surface'],
  ['surface-bright', 'on-surface'],
  ['surface-container-lowest', 'on-surface'],
  ['surface-container-low', 'on-surface'],
  ['surface-container', 'on-surface'],
  ['surface-container-high', 'on-surface'],
  ['surface-container-highest', 'on-surface'],
  ['inverse-surface', 'inverse-on-surface'],
  ['inverse-surface', 'inverse-primary'],
  ['outline'],
  ['outline-variant'],
  ['shadow'],
  ['scrim'],
];

/** The approved mockup is a light-theme picture; each hex sits beside the role that replaced it. */
const MOCKUP_COLORS = [
  { hex: '#3d5afe', role: 'primary' },
  { hex: '#dde1ff', role: 'primary-container' },
  { hex: '#d8f08f', role: 'status-success-container' },
  { hex: '#ffdcb0', role: 'status-warning-container' },
  { hex: '#f2dbff', role: 'status-letter-container' },
  { hex: '#ebe9f2', role: 'status-neutral-container' },
];

const color = (role: string) => `var(--md-sys-color-${role})`;

export function ColorsSection() {
  return (
    <CatalogSection id="colors" title="Colours">
      <h3 className={styles.groupTitle}>System roles</h3>
      <div className={styles.swatches}>
        {SYSTEM_ROLES.map(([role, on]) =>
          on ? (
            <div
              key={`${role} ${on}`}
              className={styles.swatch}
              style={{ background: color(role), color: color(on) }}
            >
              <span>{role}</span>
              <span>{on}</span>
            </div>
          ) : (
            <div key={role} className={styles.swatch}>
              <span className={styles.bar} style={{ background: color(role) }} />
              <span>{role}</span>
            </div>
          ),
        )}
      </div>

      <h3 className={styles.groupTitle}>Status roles</h3>
      <div className={styles.swatches}>
        {STATUS_ROLES.map((role) => (
          <div key={role} data-status={role} className={styles.statusPair}>
            <div className={`${styles.swatch} ${styles.statusContainer}`}>
              <span>{role}-container</span>
              <span>on-{role}-container</span>
            </div>
            <div className={`${styles.swatch} ${styles.statusAccent}`}>
              <span>{role}</span>
              <span>on-{role}</span>
            </div>
          </div>
        ))}
      </div>

      <h3 className={styles.groupTitle}>Mockup colour, then generated (light theme)</h3>
      <div className={styles.comparisons} data-theme="light">
        {MOCKUP_COLORS.map(({ hex, role }) => (
          <div key={hex} className={styles.comparison}>
            <span className={styles.bar} style={{ background: hex }} />
            <span className={styles.bar} style={{ background: color(role) }} />
            <span>
              {hex} → {role}
            </span>
          </div>
        ))}
      </div>
    </CatalogSection>
  );
}
