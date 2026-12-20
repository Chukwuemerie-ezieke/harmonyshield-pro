-- Safety kits: each school's ticks on the ready-made checklists (content lives in shared/playbooks.ts),
-- and the bursar's log of checks on payment and bank-detail change requests (never account numbers).
CREATE TABLE `playbook_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`playbook` text NOT NULL,
	`item_key` text NOT NULL,
	`done_by` text NOT NULL,
	`done_at` text NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `playbook_checks_school_item_idx` ON `playbook_checks` (`school_id`,`playbook`,`item_key`);

CREATE TABLE `payment_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer NOT NULL,
	`payee` text NOT NULL,
	`request` text NOT NULL,
	`received_via` text NOT NULL,
	`amount_naira` integer,
	`called_back` integer DEFAULT 0 NOT NULL,
	`outcome` text NOT NULL,
	`notes` text,
	`checked_by` text NOT NULL,
	`checked_by_id` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `payment_checks_school_idx` ON `payment_checks` (`school_id`);
