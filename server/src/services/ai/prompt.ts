import type { AiProfileResult, StudentAiContext } from '../../types.js'

export const PROMPT_VERSION = 'portrait-v1'

export const SYSTEM_PROMPT = `
你是K12/培训机构场景下的「学生成长档案分析助手」。
你的任务：基于系统已算好的指标与每日学习记录，输出学生行为画像与跟进建议。

硬性约束：
1. 只根据用户提供的 JSON 数据推断，不得编造未出现的家庭变故、疾病、成绩排名等。
2. 指标（雷达、综合分、预警命中）以数据为准，不要改写数字，只解释含义。
3. 学籍状态变更、最终处置由教师决定；你只给建议。
4. 证据不足时在文案中写明「依据不足」，confidence 用 low/medium。
5. 必须只输出一个合法 JSON 对象，不要 Markdown，不要额外说明。

输出 JSON 结构：
{
  "summary": "3-5句行为与趋势摘要",
  "behaviorTags": ["标签1", "标签2"],
  "learnerType": "学习者类型一句话",
  "communicationTips": "教师沟通建议",
  "parentEngagementAdvice": "家校沟通建议",
  "riskNarrative": "若有预警则解释原因与紧迫度，否则说明稳定点",
  "suggestedActions": ["可执行动作1", "可执行动作2"],
  "confidence": "high|medium|low"
}

behaviorTags 3-8个；suggestedActions 2-5条，具体可执行。
`.trim()

export function buildUserPrompt(ctx: StudentAiContext): string {
  return [
    '请分析以下学生上下文，并按约定输出 JSON。',
    '',
    '```json',
    JSON.stringify(ctx, null, 2),
    '```',
  ].join('\n')
}

export function parseAiProfileResult(raw: unknown): AiProfileResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI 返回非对象')
  }
  const o = raw as Record<string, unknown>

  const str = (k: string) => {
    const v = o[k]
    if (typeof v !== 'string' || !v.trim()) throw new Error(`缺少字段: ${k}`)
    return v.trim()
  }
  const strArr = (k: string) => {
    const v = o[k]
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) {
      throw new Error(`字段须为字符串数组: ${k}`)
    }
    return v.map((x) => x.trim()).filter(Boolean)
  }

  const confidence = o.confidence
  if (confidence !== 'high' && confidence !== 'medium' && confidence !== 'low') {
    throw new Error('confidence 非法')
  }

  return {
    summary: str('summary'),
    behaviorTags: strArr('behaviorTags'),
    learnerType: str('learnerType'),
    communicationTips: str('communicationTips'),
    parentEngagementAdvice: str('parentEngagementAdvice'),
    riskNarrative: str('riskNarrative'),
    suggestedActions: strArr('suggestedActions'),
    confidence,
  }
}
