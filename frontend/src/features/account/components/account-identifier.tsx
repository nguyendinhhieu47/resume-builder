import styles from '../account.module.css';

/** Tells password managers whose password a form is about; nothing to see or reach. */
export function AccountIdentifier({ email }: { email: string }) {
  return (
    <input
      className={styles.identifier}
      type="email"
      name="username"
      autoComplete="username"
      value={email}
      readOnly
      tabIndex={-1}
      aria-hidden="true"
    />
  );
}
