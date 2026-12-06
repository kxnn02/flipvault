export function FlipVaultMark({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="#0F172A"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="1.5"
      />
      <polygon points="19,13 51,13 51,45 41,35 41,23 29,23" fill="#9FE870" />
      <polygon points="45,51 13,51 13,19 23,29 23,41 35,41" fill="#FFFFFF" />
      <polygon points="32,26 38,32 32,38 26,32" fill="#9FE870" />
    </svg>
  );
}
