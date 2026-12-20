-- Photo and media consent register: which uses of a pupil's photo a parent or guardian agreed to.
-- Stores the decision only, never the photo.
CREATE TABLE `media_consents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`pupil` text NOT NULL,
	`class_name` text,
	`guardian_name` text,
	`uses` text NOT NULL,
	`method` text NOT NULL,
	`evidence` text,
	`consent_date` text NOT NULL,
	`valid_until` text NOT NULL,
	`withdrawn_at` text,
	`withdrawn_note` text,
	`notes` text,
	`recorded_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `media_consents_school_idx` ON `media_consents` (`school_id`);
