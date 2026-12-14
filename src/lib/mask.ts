const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const KEY = /\b(?:sk-[A-Za-z0-9_-]{12,}|sk-ant-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})\b/g
const BEARER = /\b(Bearer)\s+[A-Za-z0-9._~+/=-]{16,}/g
const WIN_HOME = /\b[A-Za-z]:\\+Users\\+[^\\\s"']+/g
const NIX_HOME = /\/(?:home|Users)\/[^/\s"']+/g

/** Hide secrets, emails and home folders before a log is shown or stored. */
export function maskText(value: string): string {
  if (!value) return value
  return value
    .replace(KEY, '[redacted key]')
    .replace(BEARER, '$1 [redacted token]')
    .replace(EMAIL, '[redacted email]')
    .replace(WIN_HOME, '[home]')
    .replace(NIX_HOME, '[home]')
}

export function maskValue(value: unknown): string {
  if (value === undefined || value === null) return 'unknown'
  if (typeof value === 'string') return maskText(value)
  try {
    return maskText(JSON.stringify(value))
  } catch {
    return 'unknown'
  }
}
