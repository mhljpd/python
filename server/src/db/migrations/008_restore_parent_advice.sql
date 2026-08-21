-- 恢复 ai_profiles.parent_engagement_advice 列
-- 迁移 007 删除了该列，但 AI 画像存储链路（saveAiProfile / getAiProfile）仍在读写，
-- 导致「生成分析」报错：table ai_profiles has no column named parent_engagement_advice
ALTER TABLE ai_profiles ADD COLUMN parent_engagement_advice TEXT NOT NULL DEFAULT '';
