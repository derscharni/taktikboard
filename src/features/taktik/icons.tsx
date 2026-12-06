import type { ReactNode } from 'react'

/** Strich-Icons (24er-Raster) und der Chip-Button der Werkzeugleiste. */

export function Icon({ d, className = 'h-3.5 w-3.5' }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

export const IC_SHIELD = 'M12 3l7 2.5V11c0 4.5-3 7.6-7 9.5-4-1.9-7-5-7-9.5V5.5Z'
export const IC_TOOLS = 'M4 6.5h9M17 6.5h3M13 4v5M4 12h3M11 12h9M7 9.5v5M4 17.5h11M19 17.5h1M15 15v5'
export const IC_CHEV = 'M9.5 6l6 6-6 6'
export const IC_SPARK = 'M12 3.5l1.7 4.6 4.6 1.7-4.6 1.7L12 16.1l-1.7-4.6-4.6-1.7 4.6-1.7Z M18.6 15.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8Z'
export const IC_CHECK = 'M5 12.5l4.5 4.5L19 7'
export const IC_PLAY = 'M8 5.5v13l10-6.5Z'
export const IC_STOP = 'M7.5 7.5h9v9h-9Z'
export const IC_PLUS = 'M12 5v14M5 12h14'
export const IC_TRASH = 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13'
export const IC_BOOKMARK = 'M7 4h10v16l-5-3.5L7 20Z'
export const IC_PALETTE = 'M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a1.5 1.5 0 0 1 0-3h6.5A3.5 3.5 0 0 0 22 10.5 8.5 8.5 0 0 0 12 3ZM7.5 10.5h.01M11 7h.01M15.5 8.5h.01'
export const IC_CUBE = 'M12 3 20 7.5v9L12 21l-8-4.5v-9Z M12 12 20 7.5 M12 12v9 M12 12 4 7.5'
export const IC_EXPAND = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
export const IC_CLOSE = 'M6 6l12 12M18 6 6 18'
export const IC_SHARE = 'M12 15V4M12 4 8.5 7.5M12 4l3.5 3.5M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12'
export const IC_BOOK = 'M5 4.5h6a2.5 2.5 0 0 1 2.5 2.5v12.5a2 2 0 0 0-2-2H5Z M19 4.5h-5.5A2.5 2.5 0 0 0 11 7 M19 4.5v13h-6.5'

export function Chip({
  pressed,
  onClick,
  children,
  ariaLabel,
}: {
  pressed?: boolean
  onClick: () => void
  children: ReactNode
  ariaLabel?: string
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={ariaLabel}
      className={`inline-flex min-h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] font-semibold ${
        pressed
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-line bg-card text-ink'
      }`}
    >
      {children}
    </button>
  )
}
