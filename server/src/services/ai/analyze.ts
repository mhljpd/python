import { buildStudentAiContext, type BuildContextInput } from './context.js'
import {
  CLASS_PROMPT_VERSION,
  CLASS_SYSTEM_PROMPT,
  buildClassUserPrompt,
  buildUserPrompt,
  parseAiProfileResult,
  parseClassProfileResult,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
} from './prompt.js'
import type {
  AiProfileRecord,
  AiProfileResult,
  CardRecord,
  DailyLog,
  RuleMetrics,
  StateEvent,
  Student,
} from '../../types.js'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LlmClient {
  chat(
    messages: ChatMessage[],
    opts?: { temperature?: number },
  ): Promise<{ text: string; model: string }>
}

function extractJson(text: string): unknown {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const m = trimmed.match(/\{[\s\S]*\}/)
    if (!m) throw new Error('无法从模型输出解析 JSON')
    return JSON.parse(m[0])
  }
}

export async function analyzeStudentPortrait(input: {
  student: Student
  metrics: RuleMetrics
  logs: DailyLog[]
  stateHistory: StateEvent[]
  cardRecords?: CardRecord[]
  llm: LlmClient
}): Promise<AiProfileRecord> {
  const ctx = buildStudentAiContext({
    student: input.student,
    metrics: input.metrics,
    logs: input.logs,
    stateHistory: input.stateHistory,
    cardRecords: input.cardRecords,
  })

  const { text, model } = await input.llm.chat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(ctx) },
    ],
    { temperature: 0.3 },
  )

  const parsed = parseAiProfileResult(extractJson(text))

  return {
    ...parsed,
    studentId: input.student.id,
    model,
    promptVersion: PROMPT_VERSION,
    createdAt: new Date().toISOString(),
  }
}

/**
 * 班级级分析：一次性把多名学生的上下文打包进一次 LLM 请求，期望返回全班学生画像对象数组。
 * 返回 Map<studentId, 画像> 与本次请求的 model/版本；缺失学生由调用方兜底，不整批抛错。
 */
export async function analyzeClassPortrait(input: {
  students: BuildContextInput[]
  llm: LlmClient
}): Promise<{
  map: Map<string, AiProfileResult>
  model: string
  promptVersion: string
  generatedAt: string
}> {
  const contexts = input.students.map((s) => buildStudentAiContext(s))
  const ids = contexts.map((c) => c.student.id)

  const { text, model } = await input.llm.chat(
    [
      { role: 'system', content: CLASS_SYSTEM_PROMPT },
      { role: 'user', content: buildClassUserPrompt(contexts) },
    ],
    { temperature: 0.3 },
  )

  return {
    map: parseClassProfileResult(extractJson(text), ids),
    model,
    promptVersion: CLASS_PROMPT_VERSION,
    generatedAt: new Date().toISOString(),
  }
}

export function createOpenAiCompatibleClient(opts: {
  apiKey: string
  baseUrl: string
  model: string
}): LlmClient {
  const requestOnce = async (
    messages: ChatMessage[],
    temperature: number,
  ): Promise<{ text: string; model: string }> => {
    const res = await fetch(`${opts.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        temperature,
        response_format: { type: 'json_object' },
        messages,
      }),
    })
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${await res.text()}`)
    }
    const data = (await res.json()) as {
      choices: Array<{ message: { content: string } }>
    }
    return {
      text: data.choices[0]?.message?.content ?? '',
      model: opts.model,
    }
  }

  return {
    async chat(messages, chatOpts) {
      const temperature = chatOpts?.temperature ?? 0.3
      // 网络到 LLM 服务商偶发连接超时，最多重试 3 次（指数退避）
      let lastErr: unknown
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          return await requestOnce(messages, temperature)
        } catch (e) {
          lastErr = e
          // 仅网络级错误重试；HTTP 4xx/5xx（鉴权、模型名等）直接抛出
          if (!(e instanceof TypeError) || attempt === 3) throw e
          await new Promise((r) => setTimeout(r, attempt * 1500))
        }
      }
      throw lastErr
    },
  }
}

export function createMockLlmClient(): LlmClient {
  return {
    async chat(messages) {
      const user = messages.find((m) => m.role === 'user')?.content ?? ''
      let name = '该生'
      const nameMatch = user.match(/"name":\s*"([^"]+)"/)
      if (nameMatch) name = nameMatch[1]

      let state = '正常'
      const stateMatch = user.match(/"state":\s*"([^"]+)"/)
      if (stateMatch) state = stateMatch[1]

      return {
        model: 'mock-portrait',
        text: JSON.stringify({
          summary: `${name}近阶段学习数据已纳入评估。当前系统状态为「${state}」。建议结合出勤记录与教师点评持续观察（演示分析，未配置模型服务）。`,
          behaviorTags: ['数据驱动观察', '需持续跟踪', state === '正常' ? '状态平稳' : '需关注'],
          learnerType: '依据不足 · 建议结合出勤表现补充学习者类型',
          communicationTips: '以鼓励为主，针对出勤异常的日期做短沟通确认原因。',
          parentEngagementAdvice: '同步近两周出勤情况，约定每日反馈。',
          riskNarrative:
            state === '正常'
              ? '当前未呈现高风险信号，维持常规教学节奏即可。'
              : `系统标记为「${state}」，请优先核对命中的出勤警示规则并安排跟进。`,
          suggestedActions: ['核对本周出勤记录', '必要时家校电话沟通'],
          studentCategory: '正常',
          teachingStrategy: '按常规教学节奏推进，试听期间重点观察课堂投入。',
          paymentLevel: state === '流失' ? '需关注' : '正常',
          paymentReason: '暂无签约意向/沟通证据，建议在试听结束前主动摸底（演示数据依据不足）。',
          paymentStrategy: '由班主任在试听第 5 天左右发起付费意向沟通。',
          homeroomStrategy: '班主任试听期内完成一次签约意向沟通并同步家长。',
          instructorStrategy: '讲师结合出勤点评做针对性教学调整。',
          assistantStrategy: '助教对异常出勤学生做 1 对 1 跟进。',
          confidence: 'low',
        }),
      }
    },
  }
}
