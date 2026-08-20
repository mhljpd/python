-- 清理未使用字段：家长姓名/电话/地址/家长画像
-- UI 不展示、AI 上下文不读取、pipeline 不再写入

ALTER TABLE students DROP COLUMN parent_name;
ALTER TABLE students DROP COLUMN parent_phone;
ALTER TABLE students DROP COLUMN address;
ALTER TABLE students DROP COLUMN parent_profile_json;
