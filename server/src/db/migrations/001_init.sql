-- ============================================================
-- 001 初始建表：用户账号、学生学籍、每日学习、状态预警、AI 画像
-- 平台：「学生成长档案」教务后台
-- ============================================================

-- 用户账号表：系统登录用户（管理员 / 班主任 / 讲师 / 助教）
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,                      -- 用户唯一 ID
  username      TEXT NOT NULL UNIQUE,                  -- 登录账号（全局唯一）
  password_hash TEXT NOT NULL,                         -- 登录密码的 bcrypt 哈希
  display_name  TEXT NOT NULL,                         -- 显示姓名（界面展示用）
  role          TEXT NOT NULL CHECK(role IN ('admin','homeroom','instructor','assistant')),  -- 角色：admin=管理员, homeroom=班主任, instructor=讲师, assistant=助教
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),  -- 创建时间
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))   -- 最近更新时间
);

-- 用户-班级绑定表：记录每个用户可访问哪些班级（数据权限的依据）
CREATE TABLE IF NOT EXISTS user_classes (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- 用户 ID（删除用户时级联删除绑定）
  class_name TEXT NOT NULL,                                          -- 绑定的班级名称
  PRIMARY KEY (user_id, class_name)                                  -- 同一用户同一班级只能绑定一次
);

-- 学生学籍表：核心实体，一个学生在系统里对应一条记录
CREATE TABLE IF NOT EXISTS students (
  id              TEXT PRIMARY KEY,        -- 学生系统编号（学号），如 AI2024001
  name            TEXT NOT NULL,           -- 学生姓名
  gender          TEXT NOT NULL,           -- 性别：男 / 女
  age             INTEGER,                 -- 年龄
  class_name      TEXT NOT NULL,           -- 所属班级名称
  enroll_date     TEXT NOT NULL,           -- 试听进班时间（学籍卡）
  status          TEXT NOT NULL,           -- 学籍状态：在读/请假/休学/毕业/退学
  phone           TEXT,                    -- 家长联系电话（冗余展示用）
  parent_name     TEXT,    -- (已废弃) 家长姓名，006 迁移已删除
  parent_phone    TEXT,    -- (已废弃) 家长电话，006 迁移已删除
  address         TEXT,    -- (已废弃) 家庭地址，006 迁移已删除
  note            TEXT,                    -- 特殊备注情况（学籍卡）
  tags_json       TEXT NOT NULL DEFAULT '[]',  -- 学生标签（JSON 数组，供 AI 分析上下文）
  personality_json TEXT,                   -- 学习性格画像（JSON：type/motivation/communication，AI 回写）
  parent_profile_json TEXT, -- (已废弃) 家长画像，006 迁移已删除
  radar_json      TEXT,                    -- 能力六维雷达数据（JSON，规则引擎产出）
  composite       INTEGER,                 -- 综合评分 0-100（规则引擎产出）
  state_level     TEXT,                    -- 当前学习状态等级（如 正常/预警/流失风险/已暂停/已结班）
  state_color     TEXT,                    -- 状态对应颜色（前端展示用）
  alerts_json     TEXT,                    -- 命中的预警规则列表（JSON 数组）
  metrics_updated_at TEXT,                 -- 指标最近重算时间
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),  -- 创建时间
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))   -- 最近更新时间
);

-- 每日学习记录表：学生每天一条，记录考勤/作业等，是规则引擎和 AI 分析的主要数据源
CREATE TABLE IF NOT EXISTS daily_logs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,            -- 自增 ID
  student_id   TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,  -- 学生 ID（删学生时级联删日志）
  log_date     TEXT NOT NULL,                                -- 记录日期（YYYY-MM-DD）
  weekday      TEXT,                                         -- 星期几（冗余，便于分析）
  attendance   TEXT NOT NULL,                                -- 出勤：出勤/迟到/请假/缺勤
  duration_min INTEGER NOT NULL DEFAULT 0,                   -- 在校时长（分钟）
  homework     TEXT NOT NULL,                                -- 作业：已提交/迟交/缺交
  hw_score     INTEGER,                                      -- 作业得分
  class_perf   INTEGER NOT NULL DEFAULT 0,                   -- 课堂表现 0-100
  comment      TEXT NOT NULL DEFAULT '',                     -- 教师点评
  activity     INTEGER NOT NULL DEFAULT 0,                   -- 活动参与度 0-100
  UNIQUE (student_id, log_date)                              -- 一个学生一天只能有一条
);

-- 每日学习记录查询索引：按学生+日期倒序
CREATE INDEX IF NOT EXISTS idx_daily_logs_student_date ON daily_logs(student_id, log_date DESC);

-- 状态事件表：记录学生学习状态的变化时间线（预警升降级等）
CREATE TABLE IF NOT EXISTS state_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,            -- 自增 ID
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,  -- 学生 ID
  event_date  TEXT NOT NULL,                                -- 事件日期
  from_level  TEXT,                                         -- 变更前状态等级
  to_level    TEXT,                                         -- 变更后状态等级
  text        TEXT NOT NULL,                                -- 事件说明文字
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))       -- 创建时间
);

-- 状态事件查询索引
CREATE INDEX IF NOT EXISTS idx_state_events_student ON state_events(student_id, created_at DESC);

-- AI 画像表：每次 AI 分析生成的学生成长画像（历史可回溯）
CREATE TABLE IF NOT EXISTS ai_profiles (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,          -- 自增 ID
  student_id      TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,  -- 学生 ID
  summary         TEXT NOT NULL,                              -- 综合画像摘要
  behavior_tags   TEXT NOT NULL,                              -- 行为标签（JSON 数组）
  learner_type    TEXT NOT NULL,                              -- 学习者类型
  communication_tips TEXT NOT NULL,                           -- 沟通建议
  parent_engagement_advice TEXT NOT NULL,                     -- 家长参与建议
  risk_narrative  TEXT NOT NULL,                              -- 风险叙事描述
  suggested_actions TEXT NOT NULL,                            -- 建议行动列表（JSON 数组）
  confidence      TEXT NOT NULL,                              -- 置信度
  model           TEXT NOT NULL,                              -- 使用的 AI 模型
  prompt_version  TEXT NOT NULL,                              -- Prompt 版本
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))     -- 生成时间
);

-- AI 画像查询索引
CREATE INDEX IF NOT EXISTS idx_ai_profiles_student ON ai_profiles(student_id, created_at DESC);
