-- 画像分析增强：新增业务分类与付费转化、角色分工维度（不破坏既有列）
ALTER TABLE ai_profiles ADD COLUMN student_category TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN teaching_strategy TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN payment_level TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN payment_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN payment_strategy TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN homeroom_strategy TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN instructor_strategy TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_profiles ADD COLUMN assistant_strategy TEXT NOT NULL DEFAULT '';