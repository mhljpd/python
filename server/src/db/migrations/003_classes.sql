-- ============================================================
-- 003 班级主数据表：维护所有班级及其启用/停用状态
-- ============================================================

-- 班级表：班级管理页数据源；状态 disabled 的班级不可再用于新增/调整学生
CREATE TABLE IF NOT EXISTS classes (
  id         TEXT PRIMARY KEY,                              -- 班级唯一 ID
  name       TEXT NOT NULL UNIQUE,                          -- 班级名称（全局唯一）
  status     TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),  -- 状态：active=启用, disabled=停用
  created_at TEXT NOT NULL DEFAULT (datetime('now'))        -- 创建时间
);

-- 从已有学生班级回填（迁移时保证 classes 表与历史数据一致）
INSERT OR IGNORE INTO classes (id, name, status)
SELECT lower(hex(randomblob(8))), class_name, 'active'
FROM (SELECT DISTINCT class_name FROM students WHERE class_name IS NOT NULL AND class_name != '');

-- 从教师绑定班级回填（同理，补齐用户已绑定的历史班级）
INSERT OR IGNORE INTO classes (id, name, status)
SELECT lower(hex(randomblob(8))), class_name, 'active'
FROM (SELECT DISTINCT class_name FROM user_classes WHERE class_name IS NOT NULL AND class_name != '');
