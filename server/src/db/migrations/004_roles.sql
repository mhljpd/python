-- 角色扩展：admin / 班主任 / 讲师 / 助教
-- SQLite 需重建 users 表以更新 CHECK；同步保留 user_classes

PRAGMA foreign_keys = OFF;

CREATE TABLE users_new (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  role          TEXT NOT NULL CHECK(role IN ('admin','homeroom','instructor','assistant')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO users_new (id, username, password_hash, display_name, role, created_at, updated_at)
SELECT
  id,
  username,
  password_hash,
  display_name,
  CASE role WHEN 'teacher' THEN 'homeroom' ELSE role END,
  created_at,
  updated_at
FROM users;

-- 先备份班级绑定，避免 DROP users 时 CASCADE 清空
CREATE TABLE user_classes_bak AS SELECT * FROM user_classes;

DROP TABLE user_classes;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE TABLE user_classes (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  PRIMARY KEY (user_id, class_name)
);

INSERT OR IGNORE INTO user_classes (user_id, class_name)
SELECT user_id, class_name FROM user_classes_bak;

DROP TABLE user_classes_bak;

PRAGMA foreign_keys = ON;
