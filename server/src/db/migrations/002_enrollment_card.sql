-- ============================================================
-- 002 学籍卡扩展：为 students 表补充学籍卡模板字段
--     、创建学习/沟通记录表 card_records
-- ============================================================

-- 学历（学籍卡）
ALTER TABLE students ADD COLUMN education TEXT;
-- 专业（学籍卡）
ALTER TABLE students ADD COLUMN major TEXT;
-- 毕业时间
ALTER TABLE students ADD COLUMN graduation_date TEXT;
-- 离开班级时间
ALTER TABLE students ADD COLUMN leave_class_date TEXT;
-- 签约意向沟通及问题反馈
ALTER TABLE students ADD COLUMN contract_feedback TEXT;
-- 是否签约：是 / 否 / 空
ALTER TABLE students ADD COLUMN contracted TEXT;
-- 签约日期
ALTER TABLE students ADD COLUMN contract_date TEXT;
-- 未签约原因
ALTER TABLE students ADD COLUMN not_contract_reason TEXT;

-- ============================================================
-- 学习/沟通记录表：档案页「学习记录」（learning）与「沟通记录」（life）
-- 点击卡片进入详情后可新增、删除；也是 AI 分析的上下文素材
-- ============================================================
CREATE TABLE IF NOT EXISTS card_records (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,            -- 自增 ID
  student_id    TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,  -- 学生 ID（删学生时级联删除）
  kind          TEXT NOT NULL CHECK(kind IN ('learning','life')),  -- 记录类型：learning=学习记录, life=沟通记录
  record_time   TEXT NOT NULL,                                -- 记录时间（YYYY-MM-DD）
  location      TEXT NOT NULL DEFAULT '',                     -- 地点（班级）
  participants  TEXT NOT NULL DEFAULT '',                     -- 参与人
  content       TEXT NOT NULL DEFAULT '',                     -- 内容
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),      -- 创建时间
  created_by    TEXT                                          -- 创建人（用户名，用于删除权限校验）
);

-- 记录查询索引：按学生+类型+时间倒序
CREATE INDEX IF NOT EXISTS idx_card_records_student
  ON card_records(student_id, kind, record_time DESC);
