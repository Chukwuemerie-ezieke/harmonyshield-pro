-- Forgot-password links (only a hash of each token is kept) and the first-sign-in password change flag.
CREATE TABLE `password_reset_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `password_reset_token_hash_idx` ON `password_reset_tokens` (`token_hash`);
CREATE INDEX `password_reset_user_idx` ON `password_reset_tokens` (`user_id`);

ALTER TABLE `users` ADD `must_change_password` integer DEFAULT 0 NOT NULL;
