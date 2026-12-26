import { useId } from 'react'

interface BrandMarkProps {
  size?: number
  className?: string
}

/**
 * SheetLog brand icon matching the Android app:
 * warm graph-paper rounded tile with a 3-color rainbow arch (charcoal / sage / amber).
 */
export function BrandMark({ size = 34, className = '' }: BrandMarkProps) {
  const clipId = useId()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" />
        </clipPath>
      </defs>

      {/* Warm paper base */}
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="8.5"
        fill="#F3EFE4"
        stroke="#E6E1D3"
        strokeWidth="1"
      />

      {/* Subtle graph-paper grid */}
      <g clipPath={`url(#${clipId})`} stroke="#E6E1D4" strokeWidth="0.6">
        <path d="M6 0v36M12 0v36M18 0v36M24 0v36M30 0v36" />
        <path d="M0 6h36M0 12h36M0 18h36M0 24h36M0 30h36" />
      </g>

      {/* 3-color rainbow arch */}
      <g fill="none" strokeWidth="1.7" strokeLinecap="round">
        <path d="M8.8 22.5a9.2 9.2 0 0 1 18.4 0" stroke="#2E2C29" />
        <path d="M11.7 22.5a6.3 6.3 0 0 1 12.6 0" stroke="#5B7B6F" />
        <path d="M14.6 22.5a3.4 3.4 0 0 1 6.8 0" stroke="#D49A5A" />
      </g>
    </svg>
  )
}
