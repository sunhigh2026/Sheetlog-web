const FALLBACK_ISSUES_URL = 'https://github.com/sunhigh2026/Sheetlog-web/issues'

export function LegalContactLink() {
  const email = import.meta.env.VITE_CONTACT_EMAIL
  if (email) {
    return (
      <a
        href={`mailto:${email}`}
        className="text-[#5B7B6F] underline underline-offset-2"
      >
        {email}
      </a>
    )
  }

  return (
    <a
      href={FALLBACK_ISSUES_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#5B7B6F] underline underline-offset-2"
    >
      Logpia Web お問い合わせ窓口（GitHub Issues）
    </a>
  )
}
