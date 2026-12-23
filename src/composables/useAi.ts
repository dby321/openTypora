import type { AiProfile } from './useSettings'

export const AI_PROVIDER_LABELS: Record<AiProfile['type'], string> = {
  claude: 'Claude Code',
  codex: 'Codex CLI',
  openai: 'OpenAI 兼容',
}

export function buildProfileEnv(profile: AiProfile | null | undefined): Record<string, string> {
  const env: Record<string, string> = {}
  if (!profile) return env
  const base = profile.baseUrl.trim()
  const key = profile.apiKey.trim()
  const model = profile.model.trim()
  if (profile.type === 'claude') {
    if (base) env.ANTHROPIC_BASE_URL = base
    if (key) env.ANTHROPIC_AUTH_TOKEN = key
    if (model) env.ANTHROPIC_MODEL = model
  } else {
    if (key) env.OPENAI_API_KEY = key
    if (base) {
      env.OPENAI_BASE_URL = base
      env.OPENAI_API_BASE = base
    }
    if (model) env.OPENAI_MODEL = model
  }
  return env
}

function escapeDouble(value: string): string {
  return value.replace(/"/g, '\"')
}

function escapeSingle(value: string): string {
  return value.replace(/'/g, "'\\''")
}

export function powershellEnv(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => `$env:${key}="${escapeDouble(value)}"`)
    .join('; ')
}

export function bashEnv(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => `export ${key}='${escapeSingle(value)}'`)
    .join('; ')
}
