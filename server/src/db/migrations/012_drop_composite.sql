-- 移除不再使用的综合分列（雷达分/综合分已从规则引擎移除；radar_json 已在 007 删除）
ALTER TABLE students DROP COLUMN composite;