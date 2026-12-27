const DEFAULT_CONTACT_EMAIL = 'sunhigh2026@gmail.com'

export function LegalContactLink() {
  const email = import.meta.env.VITE_CONTACT_EMAIL || DEFAULT_CONTACT_EMAIL
  return (
    <a
      href={`mailto:${email}`}
      className="text-[#5B7B6F] underline underline-offset-2"
    >
      {email}
    </a>
  )
}
