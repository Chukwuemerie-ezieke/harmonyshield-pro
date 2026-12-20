-- Two-step sign-in (authenticator-app codes) and the school setting that requires it for admins and DPOs.
ALTER TABLE `users` ADD `two_step_enabled` integer DEFAULT 0 NOT NULL;
ALTER TABLE `users` ADD `two_step_secret` text;
ALTER TABLE `users` ADD `two_step_last_step` integer;
ALTER TABLE `users` ADD `two_step_recovery_codes` text;
ALTER TABLE `schools` ADD `require_two_step` integer DEFAULT 0 NOT NULL;
