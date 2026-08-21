-- 班级级学员分析结果：一键分析整个班级后，将汇总快照留档，可在页面回看多次历史
CREATE TABLE IF NOT EXISTS class_analyses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  class_name   TEXT NOT NULL,                                -- 班级名
  snapshot     TEXT NOT NULL,                                -- 汇总快照（JSON：人数分布/风险名单/全量学生画像）
  total        INTEGER NOT NULL DEFAULT 0,                   -- 本次分析学生总数（冗余，便于列表展示）
  created_by   TEXT,                                         -- 触发人
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))       -- 生成时间
);

CREATE INDEX IF NOT EXISTS idx_class_analyses_class
  ON class_analyses(class_name, created_at DESC);