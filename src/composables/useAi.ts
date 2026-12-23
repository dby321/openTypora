import type { AiProfile, AiProviderType } from './useSettings'
import {
  AI_PROVIDER_LABELS,
  buildProfileEnv,
  powershellEnv,
  bashEnv,
  defaultWireApi,
  isValidEnvKey,
} from '../utils/aiEnv'

export {
  AI_PROVIDER_LABELS,
  buildProfileEnv,
  powershellEnv,
  bashEnv,
  defaultWireApi,
  isValidEnvKey,
}

export interface AiPreset {
  label: string
  type: AiProviderType
  baseUrl: string
  model: string
  wireApi?: 'responses' | 'chat'
  hint?: string
}

export const AI_PRESETS: AiPreset[] = [
  { label: 'Anthropic 官方', type: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-5' },
  { label: 'Claude 兼容中转（自定义）', type: 'claude', baseUrl: '', model: '' },
  { label: 'OpenAI 官方', type: 'codex', baseUrl: 'https://api.openai.com/v1', model: 'gpt-5', wireApi: 'responses' },
  { label: 'DeepSeek（OpenAI 兼容）', type: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', wireApi: 'chat' },
  { label: 'Moonshot Kimi（OpenAI 兼容）', type: 'openai', baseUrl: 'https://api.moonshot.cn/v1', model: 'kimi-k2-0905-preview', wireApi: 'chat' },
  { label: '通义千问 DashScope（兼容模式）', type: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', wireApi: 'chat' },
  { label: 'OpenRouter（OpenAI 兼容）', type: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', wireApi: 'chat' },
  { label: 'Ollama 本地（免密钥）', type: 'openai', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5-coder', wireApi: 'chat', hint: '本地无需 API Key' },
]

export function createProfileFromPreset(preset?: AiPreset, existingCount = 1): AiProfile {
  return {
    id: crypto.randomUUID(),
    name: preset ? preset.label : 'AI 服务 ' + existingCount,
    type: preset ? preset.type : 'claude',
    baseUrl: preset ? preset.baseUrl : '',
    apiKey: '',
    model: preset ? preset.model : '',
    wireApi: preset?.wireApi,
    extraEnv: undefined,
  }
}

export function toAiConfigInput(profile: AiProfile, removeApiKey = false) {
  return {
    profileType: profile.type,
    name: profile.name,
    baseUrl: profile.baseUrl,
    apiKey: profile.apiKey,
    model: profile.model,
    wireApi: profile.type === 'claude' ? undefined : defaultWireApi(profile),
    profileId: profile.id,
    removeApiKey,
    extraEnv: profile.extraEnv,
  }
}
