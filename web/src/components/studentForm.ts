/**
 * 学籍卡「一、学生基本信息」——仅保留模板字段
 * 学号 / 班级为系统运行所需，单独放在顶部
 */
import { localYmd } from '../lib/date'
export type StudentBasicFormValue = {
  id: string
  className: string
  name: string
  phone: string
  gender: '男' | '女'
  education: string
  major: string
  graduationDate: string
  /** 试听进班时间 */
  enrollDate: string
  leaveClassDate: string
  /** 特殊备注情况 */
  note: string
  /** 签约意向沟通及问题反馈 */
  contractFeedback: string
  contracted: '' | '是' | '否'
  contractDate: string
  notContractReason: string
  /** 标签 */
  tags: string[]
}

export const EMPTY_STUDENT_FORM = (className = ''): StudentBasicFormValue => ({
  id: '',
  className,
  name: '',
  phone: '',
  gender: '男',
  education: '',
  major: '',
  graduationDate: '',
  enrollDate: localYmd(),
  leaveClassDate: '',
  note: '',
  contractFeedback: '',
  contracted: '',
  contractDate: '',
  notContractReason: '',
  tags: [],
})

export function studentToForm(s: {
  id: string
  name: string
  gender: '男' | '女'
  className: string
  enrollDate: string
  phone?: string
  note?: string
  education?: string
  major?: string
  graduationDate?: string
  leaveClassDate?: string
  contractFeedback?: string
  contracted?: '' | '是' | '否'
  contractDate?: string
  notContractReason?: string
  tags?: string[]
}): StudentBasicFormValue {
  return {
    id: s.id,
    className: s.className,
    name: s.name,
    phone: s.phone || '',
    gender: s.gender,
    education: s.education || '',
    major: s.major || '',
    graduationDate: s.graduationDate || '',
    enrollDate: s.enrollDate,
    leaveClassDate: s.leaveClassDate || '',
    note: s.note || '',
    contractFeedback: s.contractFeedback || '',
    contracted: s.contracted === '是' || s.contracted === '否' ? s.contracted : '',
    contractDate: s.contractDate || '',
    notContractReason: s.notContractReason || '',
    tags: s.tags || [],
  }
}

export function formToStudentPayload(
  form: StudentBasicFormValue,
  opts?: { includeId?: boolean },
) {
  const payload = {
    name: form.name.trim(),
    gender: form.gender,
    className: form.className.trim(),
    enrollDate: form.enrollDate,
    phone: form.phone.trim() || undefined,
    education: form.education.trim() || undefined,
    major: form.major.trim() || undefined,
    graduationDate: form.graduationDate || undefined,
    leaveClassDate: form.leaveClassDate || undefined,
    note: form.note.trim() || undefined,
    contractFeedback: form.contractFeedback.trim() || undefined,
    contracted: form.contracted,
    contractDate: form.contractDate || undefined,
    notContractReason: form.notContractReason.trim() || undefined,
    tags: form.tags,
  }

  // 新建默认不传学号，由后端自动生成
  if (opts?.includeId === true && form.id.trim()) {
    return { id: form.id.trim(), ...payload }
  }
  return payload
}
