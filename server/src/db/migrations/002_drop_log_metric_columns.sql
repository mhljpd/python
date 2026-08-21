-- 清理每日出勤记录中已废弃的字段：时长/作业/作业得分/课堂表现 均不再采集
-- SQLite 12 列以上重建表；此处 14->10 列，采用 复制-重建-迁移 方案
ALTER TABLE daily_logs DROP COLUMN duration_min;
ALTER TABLE daily_logs DROP COLUMN homework;
ALTER TABLE daily_logs DROP COLUMN hw_score;
ALTER TABLE daily_logs DROP COLUMN class_perf;