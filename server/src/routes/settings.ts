import { Router } from 'express'
import {
  createLlmClient,
  maskApiKey,
  resolveLlmSettings,
} from '../config.js'
import {
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.js'
import * as store from '../repos/store.js'

export const settingsRouter = Router()

// 仅拦截 /api/settings 前缀；不得省略路径，否则会拦到同一挂载点(/api)下的其余路由(students/classes等)
settingsRouter.use('/settings', requireAuth, requireRole('admin'))

/** 管理员：查看分析（LLM）配置，不回传明文 Key */
settingsRouter.get('/settings/ai', (_req: AuthRequest, res) => {
  const s = resolveLlmSettings()
  res.json({
    ok: true,
    data: {
      mode: s.mode,
      source: s.source,
      baseUrl: s.baseUrl,
      model: s.model,
      cooldownHours: s.cooldownHours,
      hasApiKey: Boolean(s.apiKey),
      apiKeyMasked: maskApiKey(s.apiKey),
      protocol: 'openai-compatible',
      endpoint: `${s.baseUrl}/chat/completions`,
      presets: [
        {
          id: 'deepseek',
          label: 'DeepSeek',
          baseUrl: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
        },
        {
          id: 'openai',
          label: 'OpenAI',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
        {
          id: 'moonshot',
          label: '月之暗面 Kimi',
          baseUrl: 'https://api.moonshot.cn/v1',
          model: 'moonshot-v1-8k',
        },
      ],
    },
  })
})

settingsRouter.put('/settings/ai', (req: AuthRequest, res) => {
  const body = req.body || {}
  const clearApiKey = body.clearApiKey === true
  const apiKey =
    typeof body.apiKey === 'string' ? body.apiKey.trim() : undefined
  const baseUrl =
    typeof body.baseUrl === 'string' ? body.baseUrl.trim() : undefined
  const model = typeof body.model === 'string' ? body.model.trim() : undefined
  const cooldownHours =
    body.cooldownHours === undefined || body.cooldownHours === ''
      ? undefined
      : Number(body.cooldownHours)

  if (baseUrl !== undefined && !baseUrl) {
    return res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION', message: 'Base URL 不能为空' },
    })
  }
  if (model !== undefined && !model) {
    return res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION', message: '模型名不能为空' },
    })
  }
  if (
    cooldownHours !== undefined &&
    (!Number.isFinite(cooldownHours) || cooldownHours < 0)
  ) {
    return res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION', message: '冷却小时数无效' },
    })
  }

  store.saveLlmSettings({
    clearApiKey,
    apiKey: clearApiKey ? undefined : apiKey,
    baseUrl,
    model,
    cooldownHours,
  })

  const s = resolveLlmSettings()
  res.json({
    ok: true,
    data: {
      mode: s.mode,
      source: s.source,
      baseUrl: s.baseUrl,
      model: s.model,
      cooldownHours: s.cooldownHours,
      hasApiKey: Boolean(s.apiKey),
      apiKeyMasked: maskApiKey(s.apiKey),
    },
  })
})

/** 用当前配置发一条最小请求，验证连通性 */
settingsRouter.post('/settings/ai/test', async (_req: AuthRequest, res) => {
  const s = resolveLlmSettings()
  if (!s.apiKey) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'NO_KEY',
        message: '尚未配置 API Key，当前为演示模式',
      },
    })
  }
  try {
    const llm = createLlmClient()
    const { text, model } = await llm.chat(
      [
        {
          role: 'user',
          content:
            '只回复一个 JSON：{"ok":true}，不要其它文字。',
        },
      ],
      { temperature: 0 },
    )
    res.json({
      ok: true,
      data: {
        model,
        preview: text.slice(0, 200),
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : '测试失败'
    res.status(502).json({
      ok: false,
      error: { code: 'LLM_TEST_FAILED', message },
    })
  }
})
