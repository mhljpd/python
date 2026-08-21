-- ============================================================
-- 013 内置问卷表单模块：学生提交的问卷答卷 + 学籍合并
-- ============================================================

-- 问卷提交表：一个学生可提交多条（系统默认去重，合并取最新一条）
CREATE TABLE IF NOT EXISTS survey_submissions (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,            -- 自增 ID
  class_name        TEXT NOT NULL,                                -- 所属班级名称
  student_name      TEXT NOT NULL,                                -- 学生姓名（用于匹配学籍）
  data_json         TEXT NOT NULL,                                -- 全量答卷（JSON 对象，固定表单字段）
  merged_student_id TEXT,                                         -- 合并到学籍的学生 ID（合并后写入）
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK(status IN ('pending','merged')),        -- pending=待合并 / merged=已合并
  submitted_at      TEXT NOT NULL DEFAULT (datetime('now')),      -- 提交时间
  merged_at         TEXT                                          -- 合并时间
);

CREATE INDEX IF NOT EXISTS idx_survey_class ON survey_submissions(class_name, submitted_at DESC);

-- 学籍表新增列：合并后的问卷快照（JSON），供 AI 分析上下文注入
ALTER TABLE students ADD COLUMN survey_json TEXT;