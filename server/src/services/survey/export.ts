import type { SurveyField, SurveySubmission } from '../../types.js'

/** 导出行单元格：文本或数字 */
export type SurveyExportRow = Array<string | number>

const META_HEADERS = ['序号', '学生姓名', '班级', '提交时间', '状态', '合并学号']

/** 单元格格式化：checkbox 数组以「、」拼接，number 保留数字，缺失输出空串 */
function cellOf(field: SurveyField, data: Record<string, unknown>): string | number {
  const raw = data[field.key]
  if (raw === undefined || raw === null) return ''
  if (Array.isArray(raw)) return raw.map((v) => String(v)).join('、')
  if (field.type === 'number' && typeof raw === 'number' && Number.isFinite(raw)) return raw
  return String(raw)
}

/**
 * 问卷答卷导出表格（纯函数）：
 * 第 1 行班级/导出时间/答卷数元信息，第 2 行表头（元信息列 + 字段标签），其后每份答卷一行。
 */
export function buildSurveyExportSheet(
  submissions: SurveySubmission[],
  fields: SurveyField[],
  meta: { className?: string; exportedAt: string },
): SurveyExportRow[] {
  const title: SurveyExportRow = [
    '班级',
    meta.className || '全部班级',
    '导出时间',
    meta.exportedAt,
    '答卷数',
    submissions.length,
  ]
  const header: SurveyExportRow = [...META_HEADERS, ...fields.map((f) => f.label)]
  const rows = submissions.map((s, i) => [
    i + 1,
    s.studentName,
    s.className,
    s.submittedAt,
    s.status === 'merged' ? '已合并' : '待合并',
    s.mergedStudentId ?? '',
    ...fields.map((f) => cellOf(f, s.data)),
  ])
  return [title, header, ...rows]
}
