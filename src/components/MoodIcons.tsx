import { useI18n } from '../i18n/I18nContext'
import type { MoodLevel } from '../types/sheetlog'

interface MoodIconProps {
  level: MoodLevel
  size?: number
  active?: boolean
  className?: string
}

export function MoodIcon({ level, size = 22, active = false, className = '' }: MoodIconProps) {
  const strokeColor = active
    ? level === 5
      ? '#C2744E'
      : level === 4
        ? '#5B7B6F'
        : '#232220'
    : 'currentColor'

  switch (level) {
    case 1:
      // つらい: 雷雲 (1.5px stroke)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M6.5 14.5H17.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.4 3.7 3.7 0 0 0 6.5 14.5Z" />
          <path d="M12.4 14.5 10.6 18h2.5l-1.5 3.2" />
        </svg>
      )
    case 2:
      // いまいち: 雨雲 (1.5px stroke)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M6.5 14.5H17.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.4 3.7 3.7 0 0 0 6.5 14.5Z" />
          <path d="M8.5 17.6 7.7 20" />
          <path d="M12.4 17.6 11.6 20" />
          <path d="M16.3 17.6 15.5 20" />
        </svg>
      )
    case 3:
      // ふつう: 雲 (1.5px stroke)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M6.5 16.8H17.5a3.7 3.7 0 0 0 .55-7.36A5.2 5.2 0 0 0 8.1 8.1 3.9 3.9 0 0 0 6.5 16.8Z" />
        </svg>
      )
    case 4:
      // よい: 太陽 (1.5px stroke)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3.9" />
          <path d="M12 3.8v1.8" />
          <path d="M12 18.4v1.8" />
          <path d="M3.8 12h1.8" />
          <path d="M18.4 12h1.8" />
          <path d="m6.2 6.2 1.3 1.3" />
          <path d="m16.5 16.5 1.3 1.3" />
          <path d="m17.8 6.2-1.3 1.3" />
          <path d="m7.5 16.5-1.3 1.3" />
        </svg>
      )
    case 5:
      // 最高: バランス良く開いた三重アーチの虹 + 繊細なキラキラ (均一 1.5px stroke)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M3.4 18a8.6 8.6 0 0 1 17.2 0"
            stroke={active ? '#D07A54' : strokeColor}
          />
          <path
            d="M6.4 18a5.6 5.6 0 0 1 11.2 0"
            stroke={active ? '#DFA46C' : strokeColor}
          />
          <path
            d="M9.4 18a2.6 2.6 0 0 1 5.2 0"
            stroke={active ? '#5B7B6F' : strokeColor}
          />
          <path
            d="M18.6 4.8v2.4M17.4 6h2.4"
            stroke={active ? '#D07A54' : strokeColor}
          />
          <path
            d="M5.4 5.8v2M4.4 6.8h2"
            stroke={active ? '#DFA46C' : strokeColor}
          />
        </svg>
      )
  }
}

export function MoodBadge({ level, compact = false }: { level: MoodLevel; compact?: boolean }) {
  const { t } = useI18n()
  const isBest = level === 5
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11.5px] ${
        isBest
          ? 'bg-[#FDF0E6] text-[#B66843]'
          : 'text-[#8A877F]'
      }`}
    >
      <MoodIcon level={level} size={compact ? 14 : 15} active={isBest} />
      {!compact && <span>{t.moods[level]}</span>}
    </span>
  )
}
