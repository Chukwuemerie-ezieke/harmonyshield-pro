-- 72-hour breach clock (NDPA s.40): whether an incident involves personal data, when the school
-- became aware of it, and the decisions and dates for telling the NDPC and the people affected.
ALTER TABLE `incidents` ADD `personal_data_breach` integer DEFAULT 0 NOT NULL;
ALTER TABLE `incidents` ADD `aware_at` text;
ALTER TABLE `incidents` ADD `ndpc_decision` text;
ALTER TABLE `incidents` ADD `ndpc_decision_reason` text;
ALTER TABLE `incidents` ADD `ndpc_notified_at` text;
ALTER TABLE `incidents` ADD `people_decision` text;
ALTER TABLE `incidents` ADD `people_decision_reason` text;
ALTER TABLE `incidents` ADD `people_notified_at` text;
