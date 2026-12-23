export interface AiProfileLike {
  type: 'claude' | 'codex' | 'openai'
  baseUrl: string
  apiKey: string
  model: string
  wireApi?: 'responses' | 'chat'
  extraEnv?: Record<string, string>
}

export const AI_PROVIDER_LABELS: Record<AiProfileLike['type'], string> = {
  claude: 'Claude Code',
  codex: 'Codex CLI',
  openai: 'OpenAI 兼容',
}

export function isValidEnvKey(key: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key)
}

function mergeExtra(target: Record<string, string>, extra: Record<string, string> | undefined) {
  if (!extra) return
  for (const [key, value] of Object.entries(extra)) {
    if (isValidEnvKey(key) && value.trim() !== '') target[key] = value.trim()
  }
}

export function buildProfileEnv(profile: AiProfileLike | null | undefined): Record<string, string> {
  const env: Record<string, string> = {}
  if (!profile) return env
  mergeExtra(env, profile.extraEnv)
  const base = profile.baseUrl.trim()
  const key = profile.apiKey.trim()
  const model = profile.model.trim()
  if (profile.type === 'claude') {
    if (base) env.ANTHROPIC_BASE_URL = base
    if (key) env.ANTHROPIC_AUTH_TOKEN = key
    if (model) env.ANTHROPIC_MODEL = model
  } else {
    if (key) env.OPENAI_API_KEY = key
    if (base) env.OPENAI_BASE_URL = base
    if (model) env.OPENAI_MODEL = model
  }
  return env
}

export function defaultWireApi(profile: AiProfileLike): 'responses' | 'chat' {
  if (profile.wireApi === 'responses' || profile.wireApi === 'chat') return profile.wireApi
  const base = profile.baseUrl.trim()
  if (!base) return 'responses'
  try {
    return new URL(base).hostname.toLowerCase() === 'api.openai.com' ? 'responses' : 'chat'
  } catch {
    return 'chat'
  }
}

function escapePowerShellDoubleQuoted(value: string): string {
  const bt = String.fromCharCode(96)
  return value.split(bt).join(bt + bt).split('$').join(bt + '$').split('"').join(bt + '"')
}

export function powershellEnv(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => '$env:' + key + '="' + escapePowerShellDoubleQuoted(value) + '"')
    .join('; ')
}

export function bashEnv(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => "export " + key + "='" + value.replace(/'/g, "'\\''") + "'")
    .join('; ')
}
