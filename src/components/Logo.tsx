/** A globe split by the day/night line. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <circle cx="16" cy="16" r="13" fill="#1e293b" />
      <path d="M21 4A13 13 0 0 1 21 28C14.5 22 14.5 10 21 4Z" fill="#34d399" />
    </svg>
  )
}
