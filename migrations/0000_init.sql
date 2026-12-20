-- HavonaShield schema for Cloudflare D1 (SQLite).
-- Apply with: npx wrangler d1 migrations apply havonashield-db --local   (or --remote)
CREATE TABLE `schools` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`address` text,
	`state` text,
	`lga` text,
	`type` text DEFAULT 'secondary' NOT NULL,
	`student_count` integer DEFAULT 0,
	`ndpc_reg_number` text,
	`is_demo` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);

CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password` text NOT NULL,
	`role` text DEFAULT 'staff' NOT NULL,
	`department` text,
	`is_active` integer DEFAULT 1 NOT NULL,
	`token_version` integer DEFAULT 0 NOT NULL,
	`last_login_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `users_email_idx` ON `users` (`email`);
CREATE INDEX `users_school_idx` ON `users` (`school_id`);

CREATE TABLE `compliance_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`item_key` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'not_started' NOT NULL,
	`weight` integer DEFAULT 5,
	`due_date` text,
	`updated_at` text,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `compliance_school_key_idx` ON `compliance_items` (`school_id`,`item_key`);

CREATE TABLE `threats` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`severity` text DEFAULT 'medium' NOT NULL,
	`type` text DEFAULT 'malware' NOT NULL,
	`published_at` text NOT NULL,
	`country` text,
	`is_education_sector` integer DEFAULT 0,
	`ioc_data` text
);

CREATE TABLE `incidents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`reported_by` text NOT NULL,
	`type` text NOT NULL,
	`severity` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`step` integer DEFAULT 1,
	`description` text NOT NULL,
	`affected_systems` text,
	`affected_count` integer DEFAULT 0,
	`created_at` text NOT NULL,
	`resolved_at` text,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `incidents_school_idx` ON `incidents` (`school_id`);

CREATE TABLE `incident_actions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`incident_id` integer NOT NULL,
	`action` text NOT NULL,
	`performed_by` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`incident_id`) REFERENCES `incidents`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `incident_actions_incident_idx` ON `incident_actions` (`incident_id`);

CREATE TABLE `training_courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`duration_min` integer DEFAULT 30,
	`icon` text,
	`content_md` text,
	`quiz_json` text,
	`pass_mark` integer DEFAULT 70
);
CREATE UNIQUE INDEX `training_courses_slug_unique` ON `training_courses` (`slug`);

CREATE TABLE `training_progress` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`course_id` integer NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`score` integer,
	`started_at` text,
	`completed_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `training_courses`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `training_progress_user_course_idx` ON `training_progress` (`user_id`,`course_id`);

CREATE TABLE `news_articles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`source` text NOT NULL,
	`url` text,
	`summary` text,
	`published_at` text NOT NULL,
	`keywords` text
);

CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer,
	`user_id` integer,
	`action` text NOT NULL,
	`entity_type` text,
	`entity_id` integer,
	`details` text,
	`timestamp` text NOT NULL
);
CREATE INDEX `audit_school_ts_idx` ON `audit_log` (`school_id`,`timestamp`);

CREATE TABLE `feed_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL
);
