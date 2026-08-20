import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import { createLlmClient } from '../config.js'
import './migrate.js'
import { localYmd } from '../lib/date.js'
import { runAiForStudent } from '../services/pipeline.js'
import { computeActivity, runRuleEngine } from '../services/rules/engine.js'
import * as store from '../repos/store.js'
import type {
  Attendance,
  CardRecordKind,
  DailyLog,
  HomeworkStatus,
  Student,
} from '../types.js'

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function weekdayOf(dateStr: string) {
  return WEEKDAY[new Date(dateStr + 'T12:00:00').getDay()]
}

function pad(n: number) {
  return n < 10 ? '0' + n : '' + n
}

function fmt(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function seededRandom(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

type Profile = {
  base: number
  hw: number
  trend: number
  volat: number
}

function genLogs(studentId: string, status: Student['status'], p: Profile, days = 21): DailyLog[] {
  const rand = seededRandom(
    studentId.split('').reduce((a, c) => a + c.charCodeAt(0), 0),
  )
  const logs: DailyLog[] = []
  const today = new Date('2026-08-17')

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dow = d.getDay()
    if (dow === 0 || dow === 6) continue

    const t = 1 - i / days
    const attProb = clamp(p.base + p.trend * t + (rand() - 0.5) * p.volat, 0.15, 0.99)
    const hwProb = clamp(p.hw + p.trend * t + (rand() - 0.5) * p.volat, 0.1, 0.98)
    const r1 = rand()
    const r2 = rand()
    const r3 = rand()

    let attendance: Attendance
    if (status === '休学') attendance = '缺勤'
    else if (r1 < attProb * 0.92) attendance = '出勤'
    else if (r1 < attProb * 0.92 + 0.05) attendance = '迟到'
    else if (r1 < attProb * 0.92 + 0.1) attendance = '请假'
    else attendance = '缺勤'

    const duration =
      attendance === '出勤' ? 120 : attendance === '迟到' ? 95 + Math.floor(r2 * 20) : 0

    let homework: HomeworkStatus
    if (attendance === '缺勤') homework = '缺交'
    else if (r2 < hwProb) homework = '已提交'
    else if (r2 < hwProb + 0.08) homework = '迟交'
    else homework = '缺交'

    const hwScore =
      homework === '缺交'
        ? null
        : Math.round(
            clamp(60 + ((attProb + hwProb) / 2) * 35 + (r3 - 0.5) * 14, 55, 100),
          )
    const classPerf =
      attendance === '缺勤'
        ? 0
        : Math.round(
            clamp(55 + ((attProb + hwProb) / 2) * 40 + (rand() - 0.5) * 12, 50, 100),
          )

    const comments = {
      good: ['专注度高，主动回答问题', '独立完成，正确率高', '课堂参与积极'],
      mid: ['整体表现平稳', '基本完成任务，参与度一般'],
      poor: ['情绪状态一般，需要关注', '作业未交，已提醒', '课堂走神较多'],
    }
    let bucket: keyof typeof comments = 'mid'
    if (attendance === '缺勤' || homework === '缺交' || classPerf < 65) bucket = 'poor'
    else if (classPerf >= 85 && homework === '已提交') bucket = 'good'
    const comment = comments[bucket][i % comments[bucket].length]

    logs.push({
      studentId,
      date: fmt(d),
      weekday: weekdayOf(fmt(d)),
      attendance,
      durationMin: duration,
      homework,
      hwScore,
      classPerf,
      comment,
      activity: computeActivity({ attendance, homework, classPerf }),
    })
  }
  return logs
}

const STUDENTS: Array<Student & { profile: Profile }> = [
  {
    id: 'AI2024001',
    name: '林晓萌',
    gender: '女',
    age: 9,
    className: '一年级3班',
    enrollDate: '2024-09-01',
    status: '在读',
    phone: '138****2201',
    tags: ['专注度高', '主动提问', '课堂积极'],
    note: '性格开朗，喜欢在课堂上分享自己的想法。',
    personality: {
      type: '外向型 · 表达型学习者',
      motivation: '兴趣驱动',
      communication: '适合公开表扬',
    },
    profile: { base: 0.9, hw: 0.86, trend: 0.04, volat: 0.06 },
  },
  {
    id: 'AI2024002',
    name: '陈昊天',
    gender: '男',
    age: 10,
    className: '二年级1班',
    enrollDate: '2024-03-15',
    status: '在读',
    phone: '135****4420',
    tags: ['易分心', '拖延倾向'],
    note: '近三周出勤和作业提交出现下滑。',
    personality: {
      type: '内向型 · 操作型学习者',
      motivation: '需要外部激励',
      communication: '适合课后单独沟通',
    },
    profile: { base: 0.78, hw: 0.7, trend: -0.32, volat: 0.12 },
  },
  {
    id: 'AI2024003',
    name: '王梓涵',
    gender: '女',
    age: 8,
    className: '一年级3班',
    enrollDate: '2025-02-10',
    status: '请假',
    tags: ['细心', '合作意识强'],
    note: '因病请假中，预计本周内返校。',
    profile: { base: 0.88, hw: 0.82, trend: -0.1, volat: 0.08 },
  },
  {
    id: 'AI2024004',
    name: '张思远',
    gender: '男',
    age: 11,
    className: '三年级2班',
    enrollDate: '2023-09-01',
    status: '在读',
    tags: ['逻辑性强', '独立思考'],
    note: '学习状态稳定，逻辑类内容表现突出。',
    profile: { base: 0.92, hw: 0.9, trend: 0.02, volat: 0.05 },
  },
  {
    id: 'AI2024005',
    name: '刘雨桐',
    gender: '女',
    age: 10,
    className: '二年级1班',
    enrollDate: '2024-09-01',
    status: '休学',
    tags: ['基础扎实'],
    note: '因家庭原因休学，学籍保留。',
    profile: { base: 0.6, hw: 0.55, trend: 0, volat: 0.05 },
  },
  {
    id: 'AI2024006',
    name: '黄子墨',
    gender: '男',
    age: 9,
    className: '一年级3班',
    enrollDate: '2024-09-01',
    status: '在读',
    tags: ['自律性强', '知识掌握扎实'],
    note: '各项指标持续领先。',
    profile: { base: 0.95, hw: 0.93, trend: 0.05, volat: 0.04 },
  },
  {
    id: 'AI2024007',
    name: '赵欣然',
    gender: '女',
    age: 11,
    className: '三年级2班',
    enrollDate: '2023-09-01',
    status: '在读',
    tags: ['情绪波动', '出勤不稳定'],
    note: '近三周多次缺勤，已触发流失风险预警。',
    profile: { base: 0.55, hw: 0.48, trend: -0.42, volat: 0.14 },
  },
  {
    id: 'AI2024008',
    name: '孙艺涵',
    gender: '男',
    age: 12,
    className: '二年级1班',
    enrollDate: '2022-09-01',
    status: '毕业',
    tags: ['结业优秀'],
    note: '已完成全部课程结业。',
    profile: { base: 0.9, hw: 0.88, trend: 0.03, volat: 0.05 },
  },
]

/**
 * 学籍卡「二、学习情况记录」与「三、学勤生活沟通记录」种子。
 * 每名学生 2 条 learning + 1 条 life，内容贴合各自画像；
 * 幂等：已有足够记录（learning≥2 且 life≥1）时不再插入。
 */
const CARD_SEED: Record<
  string,
  Array<{
    kind: CardRecordKind
    recordTime: string
    location: string
    participants: string
    content: string
  }>
> = {
  AI2024001: [
    {
      kind: 'learning',
      recordTime: '2026-08-10',
      location: '一年级3班教室',
      participants: '林晓萌、教研李老师',
      content: '课堂主动举手回答问题，专注度高，当堂练习正确率 95%。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-13',
      location: '一年级3班教室',
      participants: '林晓萌、教研李老师',
      content: '阅读分享环节表达流畅，能复述故事梗概并给出自己的观点。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-14',
      location: '电话',
      participants: '林建国（父）、班主任',
      content: '家长反馈孩子在家学习兴趣高、主动阅读，建议保持每日固定学习时间。',
    },
  ],
  AI2024002: [
    {
      kind: 'learning',
      recordTime: '2026-08-11',
      location: '二年级1班教室',
      participants: '陈昊天、教研王老师',
      content: '本周专注度下降，作业出现拖延，已约定课后单独沟通。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-14',
      location: '办公室',
      participants: '陈昊天、教研王老师',
      content: '课后补做训练完成情况一般，需要持续监督，建议每日固定小目标。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-15',
      location: '电话',
      participants: '陈美玲（母）、班主任',
      content: '家长关注情绪状态，建议多鼓励少施压，家校同步每日情况。',
    },
  ],
  AI2024003: [
    {
      kind: 'learning',
      recordTime: '2026-08-05',
      location: '一年级3班教室',
      participants: '王梓涵、教研李老师',
      content: '请假前课堂表现细心，小组合作意识强，任务完成认真。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-06',
      location: '一年级3班教室',
      participants: '王梓涵、教研李老师',
      content: '合作任务中主动帮助同伴，作业书写规范。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-17',
      location: '企业微信',
      participants: '王梓涵家长、班主任',
      content: '家长告知病情好转，预计本周内返校，返校后补课安排已确认。',
    },
  ],
  AI2024004: [
    {
      kind: 'learning',
      recordTime: '2026-08-12',
      location: '三年级2班教室',
      participants: '张思远、教研陈老师',
      content: '逻辑推理类题目完成出色，解题过程条理清晰。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-15',
      location: '三年级2班教室',
      participants: '张思远、教研陈老师',
      content: '独立完成拓展题，思路清晰，正确率高，可适当增加难度。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-13',
      location: '电话',
      participants: '张思远家长、班主任',
      content: '家长反馈学习状态稳定，近期无异常，无需特别干预。',
    },
  ],
  AI2024005: [
    {
      kind: 'learning',
      recordTime: '2026-07-28',
      location: '二年级1班教室',
      participants: '刘雨桐、教研王老师',
      content: '休学前基础扎实，课堂参与稳定，作业完成质量高。',
    },
    {
      kind: 'learning',
      recordTime: '2026-07-29',
      location: '二年级1班教室',
      participants: '刘雨桐、教研王老师',
      content: '期末综合测评表现良好，具备返校后快速衔接的基础。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-10',
      location: '电话',
      participants: '刘雨桐家长、班主任',
      content: '家长确认因家庭原因休学，学籍保留，复学时间另行沟通。',
    },
  ],
  AI2024006: [
    {
      kind: 'learning',
      recordTime: '2026-08-11',
      location: '一年级3班教室',
      participants: '黄子墨、教研李老师',
      content: '各项指标持续领先，当堂练习全对，解题速度明显高于平均水平。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-14',
      location: '一年级3班教室',
      participants: '黄子墨、教研李老师',
      content: '主动为同学讲解题目，表达清晰，可培养小讲师角色。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-12',
      location: '企业微信',
      participants: '黄子墨家长、班主任',
      content: '家长反馈在家自律性强，希望保持节奏并适当安排进阶内容。',
    },
  ],
  AI2024007: [
    {
      kind: 'learning',
      recordTime: '2026-08-10',
      location: '三年级2班教室',
      participants: '赵欣然、教研陈老师',
      content: '本周两次缺勤，课堂情绪状态不稳定，需重点关注出勤。',
    },
    {
      kind: 'learning',
      recordTime: '2026-08-13',
      location: '办公室',
      participants: '赵欣然、教研陈老师',
      content: '就近期缺勤与情绪波动沟通，本人表示会尽量坚持到课。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-14',
      location: '电话',
      participants: '赵欣然家长、班主任',
      content: '家长请假较多，建议调整作息、保障到课，家校共同稳定学习节奏。',
    },
  ],
  AI2024008: [
    {
      kind: 'learning',
      recordTime: '2026-07-30',
      location: '二年级1班教室',
      participants: '孙艺涵、教研王老师',
      content: '结业测评表现优秀，各科成绩均衡，学习习惯良好。',
    },
    {
      kind: 'learning',
      recordTime: '2026-07-31',
      location: '二年级1班教室',
      participants: '孙艺涵、教研王老师',
      content: '结业典礼分享学习心得，寄语学弟学妹坚持每日练习。',
    },
    {
      kind: 'life',
      recordTime: '2026-08-02',
      location: '企业微信',
      participants: '孙艺涵家长、班主任',
      content: '家长致谢并确认完成全部课程结业，档案转入毕业生库。',
    },
  ],
}

async function seed() {
  if (store.countUsers() === 0) {
    const adminId = nanoid()
    store.createUser({
      id: adminId,
      username: 'admin',
      passwordHash: await bcrypt.hash('Admin123!', 10),
      displayName: '系统管理员',
      role: 'admin',
      classes: [],
    })

    const teacherId = nanoid()
    store.createUser({
      id: teacherId,
      username: 'teacher1',
      passwordHash: await bcrypt.hash('Teach123!', 10),
      displayName: '张老师',
      role: 'homeroom',
      classes: ['一年级3班', '二年级1班'],
    })
    console.log('Seeded users: admin / Admin123! , teacher1 / Teach123! (班主任)')
  } else {
    console.log('Users already exist, skip user seed')
  }

  for (const s of STUDENTS) {
    const { profile, ...student } = s
    store.upsertStudent(student)
    const logs = genLogs(student.id, student.status, profile)
    for (const log of logs) store.upsertLog(log)
    const metrics = runRuleEngine(student, logs)
    store.saveMetrics(student.id, metrics)
    const events = store.listStateEvents(student.id)
    if (events.length === 0) {
      store.appendStateEvent({
        studentId: student.id,
        date: '2026-08-17',
        toLevel: metrics.state.level,
        text: `学习状态初始化为「${metrics.state.level}」`,
      })
    }

    // P5: 学籍卡沟通记录（learning≥2 且 life≥1 时不补，幂等）
    const existingRecords = store.listCardRecords(student.id)
    let learningCount = existingRecords.filter((r) => r.kind === 'learning').length
    let lifeCount = existingRecords.filter((r) => r.kind === 'life').length
    for (const c of CARD_SEED[student.id] || []) {
      if (c.kind === 'learning' && learningCount >= 2) continue
      if (c.kind === 'life' && lifeCount >= 1) continue
      store.createCardRecord({
        studentId: student.id,
        kind: c.kind,
        recordTime: c.recordTime,
        location: c.location,
        participants: c.participants,
        content: c.content,
        createdBy: '系统种子',
      })
      if (c.kind === 'learning') learningCount++
      else lifeCount++
    }

    // P6: AI 画像（无画像才生成，mock 模式产出演示画像；失败不中断）
    if (!store.getLatestAiProfile(student.id)) {
      const origPersonality = student.personality
      try {
        const ai = await runAiForStudent(
          { getLlm: () => createLlmClient() },
          student.id,
        )
        console.log(`Seeded AI portrait for ${student.id} (${ai.model})`)
      } catch (e) {
        console.warn(
          `AI seed failed for ${student.id}:`,
          e instanceof Error ? e.message : e,
        )
      }
      // AI 回写会覆盖种子学生精心设计的 personality，这里恢复
      if (origPersonality) {
        store.patchStudent(student.id, { personality: origPersonality })
      }
    }
  }

  console.log(`Seeded ${STUDENTS.length} students with daily logs + metrics`)
}

seed().catch((e) => {
  console.error(e)
  process.exit(1)
})
