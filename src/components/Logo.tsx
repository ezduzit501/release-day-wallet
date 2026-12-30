export function Logo({ size = 30 }: { size?: number }) {
  // A door standing open onto a rising sun.
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#0f5c3f" />
      <circle cx="16" cy="21" r="6" fill="#f6c56f" />
      <rect x="4" y="21" width="24" height="7" fill="#0f5c3f" />
      <path d="M9 27V9.5A1.5 1.5 0 0 1 10.5 8h11A1.5 1.5 0 0 1 23 9.5V27" fill="none" stroke="#f7f3ea" strokeWidth="2" />
      <path d="M9 27V8l6 2.5V27" fill="#f7f3ea" opacity="0.9" />
    </svg>
  );
}
