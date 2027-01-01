export interface LogoMarkProps {
  /** Width and height in CSS px. */
  size?: number;
  className?: string;
}

/**
 * The EzCV mark: an "e" bent from one wire, like a paper clip. It takes the text colour and is
 * hidden from screen readers, so the name stands beside it or in the label of its link.
 * The tab and home screen icons (`src/app/favicon.ico`, `icon.svg`, `apple-icon.png`) show it too.
 */
export function LogoMark({ size = 32, className }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M89.99 134.9L174 86.39A17.36 17.36 0 0 0 156.64 56.33L72.63 104.84A52.06 52.06 0 0 0 124.7 195.02L217.19 141.62A15.58 15.58 0 0 1 232.76 168.59L140.27 221.99A83.22 83.22 0 0 1 57.06 77.86L141.07 29.36A48.51 48.51 0 0 1 189.57 113.37L105.56 161.87A15.58 15.58 0 0 1 89.99 134.9Z" />
    </svg>
  );
}
