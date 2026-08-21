-- 清理已废弃字段：雷达图数据、家校建议
-- radar_json：规则引擎内部存储，已无前端消费，且引擎每次重算
-- parent_engagement_advice：AI 画像字段，用户层面已移除展示

ALTER TABLE students DROP COLUMN radar_json;
ALTER TABLE ai_profiles DROP COLUMN parent_engagement_advice;