import dotenv from 'dotenv'
import {
  createMockLlmClient,
  createOpenAiCompatibleClient,
  type LlmClient,
} from './services/ai/analyze.js'
import * as store from './repos/store.js'

dotenv.config()

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'wenjuan-dev-secret-change-me',
  allowRegister: (process.env.ALLOW_REGISTER || 'true') === 'true',
  /** 环境变量兜底；运行时以数据库「分析配置」优先 */
  aiCooldownHours: Number(process.env.AI_COOLDOWN_HOURS || 24),
  llmApiKey: process.env.LLM_API_KEY || '',
  llmBaseUrl: process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1',
  llmModel: process.env.LLM_MODEL || 'deepseek-chat',
}

export type ResolvedLlmSettings = {
  apiKey: string
  baseUrl: string
  model: string
  cooldownHours: number
  /** 配置来源：db 表示管理员界面已写入；env 表示仅用环境变量 */
  source: 'db' | 'env'
  mode: 'live' | 'mock'
}

export function resolveLlmSettings(): ResolvedLlmSettings {
  const raw = store.getLlmSettingsRaw()
  const hasDbRow =
    raw.apiKey !== undefined ||
    raw.baseUrl !== undefined ||
    raw.model !== undefined ||
    raw.cooldownHours !== undefined

  const apiKey = (raw.apiKey !== undefined ? raw.apiKey : config.llmApiKey).trim()
  const baseUrl = (
    raw.baseUrl !== undefined ? raw.baseUrl : config.llmBaseUrl
  ).replace(/\/$/, '')
  const model = raw.model !== undefined ? raw.model : config.llmModel
  const cooldownHours =
    raw.cooldownHours !== undefined ? raw.cooldownHours : config.aiCooldownHours

  return {
    apiKey,
    baseUrl,
    model,
    cooldownHours,
    source: hasDbRow ? 'db' : 'env',
    mode: apiKey ? 'live' : 'mock',
  }
}

export function createLlmClient(): LlmClient {
  const s = resolveLlmSettings()
  if (!s.apiKey) {
    return createMockLlmClient()
  }
  return createOpenAiCompatibleClient({
    apiKey: s.apiKey,
    baseUrl: s.baseUrl,
    model: s.model,
  })
}

export function maskApiKey(apiKey: string): string {
  if (!apiKey) return ''
  if (apiKey.length <= 8) return '••••••••'
  return `${apiKey.slice(0, 3)}••••${apiKey.slice(-4)}`
}
