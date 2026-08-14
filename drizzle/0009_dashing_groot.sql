ALTER TABLE `users` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `users` ADD `isPrimary` boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE `tools` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `maintenances` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `requests` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `epis` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `photos` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `itemLogs` ADD `managerId` int;--> statement-breakpoint
ALTER TABLE `onCall` ADD `managerId` int;--> statement-breakpoint
