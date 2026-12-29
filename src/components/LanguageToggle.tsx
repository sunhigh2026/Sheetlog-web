import { useI18n } from '../i18n/I18nContext'

interface LanguageToggleProps {
  className?: string
  compact?: boolean
}

export function LanguageToggle({ className = '', compact = false }: LanguageToggleProps) {
  const { lang, setLang } = useI18n()

  const baseBtn = compact
    ? 'px-2 py-0.5 text-[10.5px] font-semibold tracking-wider rounded-full transition-colors cursor-pointer'
    : 'px-2.5 py-1 text-[11px] font-semibold tracking-wider rounded-full transition-colors cursor-pointer'

  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center rounded-full border border-[#E6E2D8] bg-[#FFFFFF] p-0.5 shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('ja')}
        aria-pressed={lang === 'ja'}
        className={`${baseBtn} ${
          lang === 'ja'
            ? 'bg-[#1D6F42] text-white'
            : 'text-[#5D645E] hover:text-[#1F2421]'
        }`}
      >
        JA
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`${baseBtn} ${
          lang === 'en'
            ? 'bg-[#1D6F42] text-white'
            : 'text-[#5D645E] hover:text-[#1F2421]'
        }`}
      >
        EN
      </button>
    </div>
  )
}
