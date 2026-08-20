CREATE TABLE `appSettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`managerId` int,
	`maxPhotosPerRequest` int NOT NULL DEFAULT 3,
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `appSettings_id` PRIMARY KEY(`id`)
);
