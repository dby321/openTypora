export interface CodeLanguageOption {
  value: string
  label: string
}

export const CODE_LANGUAGES: CodeLanguageOption[] = [
  { value: 'plaintext', label: '纯文本' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'python', label: 'Python' },
  { value: 'bash', label: 'Bash' },
  { value: 'shell', label: 'Shell' },
  { value: 'sql', label: 'SQL' },
  { value: 'java', label: 'Java' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'yaml', label: 'YAML' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'xml', label: 'XML' },
  { value: 'diff', label: 'Diff' },
]

const EXTRA_LABELS: Record<string, string> = {
  text: '纯文本',
  txt: '纯文本',
  js: 'JavaScript',
  ts: 'TypeScript',
  sh: 'Shell',
  py: 'Python',
  md: 'Markdown',
  yml: 'YAML',
  cxx: 'C++',
  cs: 'C#',
  rs: 'Rust',
  rb: 'Ruby',
  php: 'PHP',
  kotlin: 'Kotlin',
  swift: 'Swift',
  vue: 'Vue',
  toml: 'TOML',
  ini: 'INI',
}

export function languageLabel(language: string | null | undefined): string {
  const raw = String(language ?? '').trim()
  if (!raw) return '纯文本'
  const key = raw.toLowerCase()
  const fromList = CODE_LANGUAGES.find((item) => item.value === key)
  if (fromList) return fromList.label
  if (EXTRA_LABELS[key]) return EXTRA_LABELS[key]
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}
