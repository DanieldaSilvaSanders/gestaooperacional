CREATE TABLE `itemLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemType` varchar(40) NOT NULL,
	`itemId` int NOT NULL,
	`technicianId` int,
	`action` varchar(50) NOT NULL,
	`note` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `itemLogs_id` PRIMARY KEY(`id`)
);
