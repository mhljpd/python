-- ============================================================
-- 005 应用设置表：通用键值对存储（如 AI 分析配置）
-- ============================================================
CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,                              -- 设置项键名（唯一）
  value      TEXT NOT NULL,                                 -- 设置项值（字符串，复杂结构存 JSON）
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))        -- 最近更新时间
);
