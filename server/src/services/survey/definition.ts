import type { SurveyField } from '../../types.js'

/**
 * 内置问卷：固定表单模块定义。
 * overlap 标注与学籍档案重叠的字段，合并时写入对应档案列；
 * 其余字段统一存入 students.survey_json，供 AI 分析上下文注入。
 * visibleWhen：条件题仅在父选项匹配时展示/必填。
 */
export const SURVEY_FIELDS: SurveyField[] = [
  /* ---------- 基本信息（含学籍重叠字段） ---------- */
  { key: 'name', section: '基本信息', label: '学生姓名', type: 'text', required: true, overlap: 'name', placeholder: '请填写真实姓名' },
  { key: 'phone', section: '基本信息', label: '手机号', type: 'text', required: true, overlap: 'phone', placeholder: '请输入11位手机号' },
  { key: 'gender', section: '基本信息', label: '性别', type: 'radio', options: ['男', '女'], overlap: 'gender', required: true },
  { key: 'age', section: '基本信息', label: '年龄', type: 'number', overlap: 'age', required: true },
  { key: 'nativePlace', section: '基本信息', label: '籍贯', type: 'text', required: true },
  { key: 'residence', section: '基本信息', label: '目前居住地', type: 'text', required: true },

  /* ---------- 教育背景 ---------- */
  { key: 'education', section: '教育背景', label: '最高学历', type: 'select', options: ['全日制本科', '专升本', '大专', '中专/高中', '硕士及以上', '其他'], overlap: 'education', required: true },
  { key: 'graduationDate', section: '教育背景', label: '最高学历毕业时间（如：2026年6月）', type: 'text', overlap: 'graduationDate', placeholder: '如：2026年6月', required: true },
  { key: 'major', section: '教育背景', label: '本科/专科专业方向', type: 'radio', required: true, options: ['设计类/艺术类/文学类/新闻类/动画媒体类/数字媒体类', '计算机/软件工程类', '市场营销/广告/电商类', '教育类', '其他专业'] },
  {
    key: 'majorDetail',
    section: '教育背景',
    label: '其他专业具体说明',
    type: 'text',
    required: true,
    placeholder: '请填写具体专业名称',
    visibleWhen: { key: 'major', equals: '其他专业' },
  },
  { key: 'schoolLevel', section: '教育背景', label: '毕业院校层级', type: 'radio', required: true, options: ['专科', '普通本科', '其他'] },
  { key: 'freshGraduate', section: '教育背景', label: '是否应届生（毕业未满一年）', type: 'radio', required: true, options: ['是', '否'] },

  /* ---------- 工作经历 ---------- */
  { key: 'hasCrossIndustryExp', section: '工作经历', label: '是否具备跨行业工作经验', type: 'radio', required: true, options: ['否', '是'] },
  {
    key: 'crossIndustryDetail',
    section: '工作经历',
    label: '跨行业经历详情',
    type: 'text',
    required: true,
    placeholder: '如：3年平面设计转AIGC行业',
    visibleWhen: { key: 'hasCrossIndustryExp', equals: '是' },
  },
  { key: 'hasCreationExp', section: '工作经历', label: '是否已有创作类或相关岗位工作经验', type: 'radio', required: true, options: ['否', '是'] },
  { key: 'employmentStatus', section: '工作经历', label: '当前就业状态', type: 'select', required: true, options: ['在职', '待业', '在校学生', '自由职业', '尚未工作'] },
  {
    key: 'idleDuration',
    section: '工作经历',
    label: '待业时长（单位：个月）',
    type: 'text',
    required: true,
    placeholder: '如：3',
    visibleWhen: { key: 'employmentStatus', equals: '待业' },
  },
  {
    key: 'recentWork',
    section: '工作经历',
    label: '最近一份工作情况（如有）：请填写岗位名称与离职原因',
    type: 'textarea',
    placeholder: '请填写岗位名称、在职时间及离职原因',
    required: true,
    visibleWhen: { key: 'employmentStatus', in: ['在职', '待业', '自由职业'] },
  },

  /* ---------- AIGC 基础 ---------- */
  { key: 'aigcSkill', section: 'AIGC 基础', label: '报名 AIGC 课程前是否接触过 AIGC 工具（Midjourney、Stable Diffusion、ComfyUI、可灵、即梦、Runway 等）', type: 'radio', required: true, options: ['从未接触', '偶尔尝试', '能独立出图', '已有商业项目经验'] },
  { key: 'creationBase', section: 'AIGC 基础', label: '是否具备传统绘画、设计软件或创作基础', type: 'radio', required: true, options: ['否', '是'] },
  {
    key: 'baseTools',
    section: 'AIGC 基础',
    label: '如果具备相关基础，请选择对应类型',
    type: 'checkbox',
    required: true,
    options: ['Photoshop', '剪辑软件', '手绘/板绘基础', '其他'],
    visibleWhen: { key: 'creationBase', equals: '是' },
  },
  { key: 'aigcKnowledge', section: 'AIGC 基础', label: '对 AIGC（AI生成内容）的了解程度', type: 'select', options: ['完全不了解', '有基本概念', '基本了解其工作原理', '深入了解并能实际运用'], required: true },
  { key: 'portfolio', section: 'AIGC 基础', label: '是否已有个人作品集或可展示的创作成果', type: 'radio', required: true, options: ['有', '没有'] },

  /* ---------- 报名与付费 ---------- */
  { key: 'decisionMaker', section: '报名与付费', label: '报名决策主体', type: 'select', options: ['学生本人', '父母/家人', '学生与家人商量后决定', '其他'], required: true },
  { key: 'motivation', section: '报名与付费', label: '报名核心动机', type: 'checkbox', required: true, options: ['就业转岗', '技能升级', '兴趣驱动', '家长安排', '跟风/从众', '其他明确目标'] },
  { key: 'courseExpectation', section: '报名与付费', label: '对课程结果的具体期望', type: 'checkbox', required: true, options: ['3个月内找到AIGC相关岗位', '具备独立接单能力', '实现升职加薪', '其他'] },
  { key: 'paymentConcern', section: '报名与付费', label: '付费顾虑点', type: 'textarea', required: true, placeholder: '请填写报名付费方面的顾虑（如无，请填写"无"）' },
  { key: 'specialNote', section: '报名与付费', label: '特别情况说明', type: 'textarea', required: true, placeholder: '请填写其他需要特别说明的情况，如家庭特殊情况、健康状况、学习障碍、既往培训经历、强烈个人诉求等。如无，请填写"无"' },
]

/** 表单名称（学籍卡展示 / 公开页标题） */
export const SURVEY_TITLE = '学员入学信息调研表'
